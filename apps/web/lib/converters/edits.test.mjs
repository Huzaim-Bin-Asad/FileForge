// Previewing a document and putting the edits back in. No database or network needed.
import assert from "node:assert/strict";
import { test } from "node:test";
import "./testHooks.mjs";

const { convertFile, previewFile } = await import("./registry.ts");
const { CONVERSION_PAIRS } = await import("./catalog.ts");
const { applyEdits, editsSchema } = await import("./applyEdits.ts");
const { toPreview } = await import("./edits.ts");
const { READERS } = await import("./readers.ts");
const { WRITERS } = await import("./writers.ts");
const { extractPdfText } = await import("./pdf.ts");

const typeFor = (from, to) => CONVERSION_PAIRS.find((p) => p.extensions.includes(from) && p.extensions.includes(to)).type;
const words = (sections) =>
  sections.flatMap((s) => [s.title ?? "", ...s.blocks.map((b) => (b.type === "table" ? b.rows.flat().join(" ") : b.runs.map((r) => r.text).join("")))]).join(" ").replace(/\s+/g, " ");
const text = async (to, buffer) => (to === "pdf" ? (await extractPdfText(buffer)).replace(/\s+/g, " ") : words(await READERS[to](buffer)));

const MD = Buffer.from("# Harbour\n\nOld words here.\n\nRemove me.\n\n| Pier | Level |\n|---|---|\n| North | 1 |\n| South | 2 |\n| East | 3 |\n");
const EDITS = [{ section: 0, seen: 4, blocks: [
  0,
  { type: "paragraph", runs: [{ text: "New " }, { text: "bold", bold: true }, { text: " words." }] },
  { type: "table", of: 3, seen: 4, rows: [0, ["North", "9.5"], 3] },
  { type: "paragraph", runs: [{ text: "Added at the end." }] },
] }];

test("edits show up in every format", async () => {
  for (const to of ["pdf", "docx", "xlsx", "pptx", "epub", "html", "txt"]) {
    const { buffer } = await convertFile(typeFor("md", to), MD, "a.md", { edits: EDITS });
    const out = await text(to, buffer);
    for (const part of ["Harbour", "New bold words.", "9.5", "East", "Added at the end."]) assert.ok(out.includes(part), `${to} lost "${part}": ${out}`);
    for (const part of ["Old words", "Remove me", "South"]) assert.ok(!out.includes(part), `${to} kept "${part}"`);
  }
});

test("a PDF can be previewed and edited for every format", async () => {
  const pdf = Buffer.from(await WRITERS.pdf(READERS.md(MD), "a"));
  for (const to of ["docx", "xlsx", "pptx", "epub", "html", "md", "txt"]) {
    const sections = await previewFile(typeFor("pdf", to), pdf, "a.pdf");
    // Excel gets only the tables when a PDF has them.
    assert.match(words(sections), to === "xlsx" ? /North/ : /Harbour/);
    const edits = [{ section: 0, seen: sections[0].blocks.length, blocks: [{ type: "paragraph", runs: [{ text: "Replaced" }] }] }];
    const out = await text(to, (await convertFile(typeFor("pdf", to), pdf, "a.pdf", { edits })).buffer);
    assert.ok(out.includes("Replaced") && !/Harbour|North/.test(out), `${to}: ${out}`);
  }
});

test("a long document is previewed in part and kept whole", () => {
  const rows = Array.from({ length: 50 }, (_, i) => [`r${i}`, "x"]);
  const doc = [{ blocks: [{ type: "paragraph", runs: [{ text: "one" }] }, { type: "table", header: false, rows }, { type: "paragraph", runs: [{ text: "last" }] }] }];
  const [section] = toPreview(doc, 400);
  assert.equal(section.totalBlocks, 3);
  assert.equal(section.blocks.length, 2);
  const seen = section.blocks[1].rows.length;
  assert.ok(seen > 0 && seen < 50);
  assert.equal(section.blocks[1].totalRows, 50);
  const [out] = applyEdits(doc, [{ section: 0, seen: 2, blocks: [0, { type: "table", of: 1, seen, rows: [["new", "y"], 1] }] }]);
  assert.equal(out.blocks.length, 3);
  assert.deepEqual(out.blocks[1].rows, [["new", "y"], rows[1], ...rows.slice(seen)]);
  assert.equal(out.blocks[2].runs[0].text, "last");
});

test("unsafe, mismatched and empty edits", async () => {
  const doc = [{ title: "Sheet", blocks: [{ type: "table", header: true, rows: [["a", "b"], ["c", "d"]] }] }];
  const one = (blocks, title) => applyEdits(doc, [{ section: 0, seen: 1, blocks, title }]);
  for (const blocks of [[5], [0, 0], [{ type: "table", of: 0, seen: 2, rows: [0, 0] }], [{ type: "table", of: 0, seen: 2, rows: [["only one"]] }]]) {
    assert.throws(() => one(blocks), /don’t match this file/);
  }
  assert.throws(() => applyEdits(doc, [{ section: 3, seen: 0, blocks: [] }]), /don’t match/);
  const [out] = one([{ type: "paragraph", runs: [{ text: "x\u0000y", href: "javascript:alert(1)" }] }, { type: "paragraph", runs: [{ text: "  " }] }], "New  name");
  assert.deepEqual(out.blocks, [{ type: "paragraph", runs: [{ text: "xy", href: undefined }] }]);
  assert.equal(out.title, "New name");
  assert.equal(editsSchema.safeParse([{ section: 0, seen: 0, blocks: [{ type: "heading", level: 9, runs: [] }] }]).success, false);
  await assert.rejects(convertFile("word-markdown", MD, "a.md", { edits: [{ section: 0, seen: 4, blocks: [] }] }), /nothing to convert/);
});
