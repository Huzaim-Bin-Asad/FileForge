import "../converters/testHooks.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

const { EMPTY_DRAFT, draftReducer, kindOf, textOf, toEdits } = await import("../../components/preview/draft.ts");
const { editsSchema } = await import("../converters/applyEdits.ts");

const item = (text, index, depth = 0) => ({ type: "item", ordered: true, index, depth, runs: [{ text }] });
const P = (text) => ({ type: "paragraph", runs: [{ text }] });
const load = (...blocks) => draftReducer(EMPTY_DRAFT, { type: "load", sections: [{ blocks, totalBlocks: blocks.length }] });
const act = (state, block, action) => draftReducer(state, { section: 0, block: block === null ? null : state.sections[0].blocks[block].id, ...action });
const blocks = (state) => state.sections[0].blocks;
const texts = (state) => blocks(state).map((b) => (b.runs ? b.runs.map((r) => r.text).join("") : b.type));
const numbers = (state) => blocks(state).filter((b) => b.type === "item").map((b) => b.index);
const sent = (state) => editsSchema.parse(JSON.parse(JSON.stringify(toEdits(state.sections))))[0].blocks;

test("numbered lists count on after every kind of change", () => {
  const list = load(item("a", 1), item("b", 2), item("c", 3));
  assert.deepEqual(numbers(act(list, 0, { type: "remove" })), [1, 2]);
  assert.deepEqual(numbers(act(list, 1, { type: "remove" })), [1, 2]);
  const moved = act(list, 2, { type: "move", to: "up" });
  assert.deepEqual([texts(moved), numbers(moved)], [["a", "c", "b"], [1, 2, 3]]);
  const split = act(list, 0, { type: "split", before: [{ text: "a" }], after: [{ text: "x" }] });
  assert.deepEqual([texts(split), numbers(split)], [["a", "x", "b", "c"], [1, 2, 3, 4]]);
  assert.deepEqual(numbers(act(list, 1, { type: "indent", by: 1 })), [1, 1, 2]);
  assert.deepEqual(numbers(act(act(list, 1, { type: "indent", by: 1 }), 1, { type: "indent", by: -1 })), [1, 2, 3]);
});

test("lists nobody touched keep their own numbers", () => {
  const odd = act(load(item("a", 1), item("b", 5), P("z")), 2, { type: "insert", side: "below", blocks: [P("new")] });
  assert.deepEqual(numbers(odd), [1, 5]);
  assert.deepEqual(sent(odd).slice(0, 3), [0, 1, 2]);
});

test("Enter splits and Backspace joins, with the cursor where the text met", () => {
  const split = act(load({ type: "heading", level: 2, runs: [{ text: "Head" }] }), 0, { type: "split", before: [{ text: "Head" }], after: [] });
  assert.deepEqual(blocks(split).map((b) => b.type), ["heading", "paragraph"]);
  const joined = act(load(P("one "), P("two")), 1, { type: "merge", direction: "up" });
  assert.deepEqual([texts(joined), joined.caret.at], [["one two"], 4]);
  assert.equal(blocks(act(load(item("a", 1)), 0, { type: "merge", direction: "up" }))[0].type, "paragraph");
  const ended = act(load(item("a", 1), item("", 2)), 1, { type: "split", before: [], after: [] });
  assert.equal(blocks(ended)[1].type, "paragraph");
});

test("a line turns into any kind and back, and undo and redo follow", () => {
  let state = load(P("words"));
  for (const kind of ["title", "heading", "subheading", "bullets", "numbers", "checklist", "quote", "text"]) {
    state = act(state, 0, { type: "become", kind });
    assert.equal(kindOf(blocks(state)[0]), kind);
    sent(state);
  }
  state = draftReducer(state, { type: "undo" });
  assert.equal(kindOf(blocks(state)[0]), "quote");
  state = draftReducer(state, { type: "redo" });
  assert.equal(kindOf(blocks(state)[0]), "text");
  assert.equal(act(state, 0, { type: "remove" }).future.length, 0);
});

test("moved rows, new columns and copies are sent so the server can rebuild them", () => {
  const table = load({ type: "table", header: true, rows: [["a", "b"], ["1", "2"]], totalRows: 9 });
  const wider = act(table, 0, { type: "addColumn", column: 0, side: "below" });
  assert.deepEqual(sent(wider)[0], { type: "table", of: 0, columns: [0, null, 1], rows: [0, 1], seen: 2 });
  assert.deepEqual(sent(act(wider, 0, { type: "removeColumn", column: 0 }))[0].columns, [null, 1]);
  const copy = act(load({ type: "table", header: true, rows: [["a"], ["1"]] }), 0, { type: "duplicate" });
  assert.deepEqual(sent(copy), [0, { type: "table", of: null, header: true, rows: [["a"], ["1"]], seen: 0 }]);
  const added = act(table, null, { type: "insert", side: "above", blocks: [{ type: "image", image: "x", width: 50, align: "left", alt: "", caption: "" }, { type: "break" }, textOf("checklist")] });
  assert.deepEqual(sent(added).map((b) => b.type ?? b), ["image", "break", "item", 0]);
});

test("a line started by a click goes again if nothing is typed in it", () => {
  const before = draftReducer(EMPTY_DRAFT, { type: "load", sections: [{ blocks: [{ type: "paragraph", runs: [{ text: "One" }] }], totalBlocks: 1 }] });
  const end = { section: 0, block: null, side: "below" };
  const started = draftReducer(before, { type: "start", ...end });
  assert.equal(started.sections[0].blocks.length, 2);
  const left = draftReducer(started, { type: "leave" });
  assert.equal(left.sections, before.sections);
  assert.equal(left.past.length, 0);

  // Starting again further down replaces the first try instead of adding to it.
  const lower = draftReducer(started, { type: "start", ...end, lines: 2 });
  assert.equal(lower.sections[0].blocks.length, 4);
  assert.equal(lower.past.length, 1);

  const block = lower.started.block;
  const typed = draftReducer(lower, { type: "text", section: 0, block, runs: [{ text: "Here" }] });
  assert.equal(draftReducer(typed, { type: "leave" }).sections, typed.sections);
});

test("what is added from an empty line takes its place", () => {
  let state = draftReducer(EMPTY_DRAFT, { type: "load", sections: [{ blocks: [{ type: "paragraph", runs: [{ text: "One" }] }], totalBlocks: 1 }] });
  state = draftReducer(state, { type: "start", section: 0, block: null, side: "below" });
  state = draftReducer(state, { type: "insert", section: 0, block: state.started.block, side: "below", replace: true, blocks: [{ type: "rule" }] });
  assert.deepEqual(state.sections[0].blocks.map((b) => b.type), ["paragraph", "rule"]);
});
