import "./testHooks.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const { layoutPages, joinPages } = await import("./pdfLayout.ts");
const { previewFile, convertFile } = await import("./registry.ts");
const { CONVERSION_PAIRS } = await import("./catalog.ts");
const typeFor = (a, b) => CONVERSION_PAIRS.find((p) => p.extensions.includes(a) && p.extensions.includes(b)).type;

const LONG = "Orders rose in every region this quarter and the east led the rest";
/** Each character is half as wide as it is tall. */
const at = (x, y, text, { size = 10, bold = false } = {}) => ({ text, x, right: x + text.length * size * 0.5, y, size, bold, italic: false });
const read = (...pages) => joinPages(layoutPages(pages.map((pieces) => ({ height: 800, pieces }))));
const text = (block) => block.runs.map((r) => r.text).join("");

test("larger and short bold lines are headings, levelled by size", () => {
  const blocks = read([at(50, 700, "Report", { size: 20 }), at(50, 660, LONG), at(50, 648, "again."), at(50, 620, "Results", { size: 14 }), at(50, 600, LONG), at(50, 570, "Detail", { bold: true }), at(50, 550, LONG)]);
  assert.deepEqual(blocks.map((b) => b.type + (b.level ?? "")), ["heading1", "paragraph", "heading2", "paragraph", "heading3", "paragraph"]);
  assert.equal(text(blocks[1]), `${LONG} again.`);
});

test("bullets and numbers make lists, nested by indent, with wrapped lines kept", () => {
  const blocks = read([at(50, 700, `• ${LONG}`), at(60, 688, "and more"), at(70, 670, "◦ inner"), at(50, 650, "3. third")]);
  assert.deepEqual(blocks.map((b) => [b.type, b.ordered, b.depth, b.index, text(b)]), [
    ["item", false, 0, 1, `${LONG} and more`],
    ["item", false, 1, 1, "inner"],
    ["item", true, 0, 3, "third"],
  ]);
});

test("lined-up text is a table, with wrapped cells joined and centred headings in their column", () => {
  const blocks = read([
    at(70, 700, "Task", { bold: true }), at(250, 700, "Notes", { bold: true }),
    at(50, 670, "Depot"), at(200, 670, "Opens in the month of"), at(200, 658, "May next year"),
    at(50, 630, "Vans"), at(200, 630, "Two"),
    at(50, 560, LONG),
  ]);
  assert.deepEqual(blocks[0], { type: "table", header: true, rows: [["Task", "Notes"], ["Depot", "Opens in the month of May next year"], ["Vans", "Two"]] });
  assert.equal(blocks[1].type, "paragraph");
});

test("figures in close rows stay in rows of their own", () => {
  const rows = [["North", "12", "40"], ["", "13", "41"], ["South", "", "42"], ["East", "15", "43"]];
  const blocks = read(rows.flatMap((r, i) => r.flatMap((c, j) => (c ? [at(50 + j * 100, 700 - i * 12, c)] : []))));
  assert.deepEqual(blocks[0].rows, rows);
});

test("columns are read one after the other, and a sentence runs on over a page break", () => {
  const column = (x, word) => Array.from({ length: 12 }, (_, i) => at(x, 700 - i * 12, `${word} ${i} filling the column`));
  const two = read([...column(50, "left"), ...column(300, "right")]);
  assert.match(two.map(text).join(" "), /left 0.*left 11.*right 0.*right 11/);
  const pages = read([at(50, 100, LONG), at(290, 20, "1")], [at(50, 700, "of them."), at(290, 20, "2")]);
  assert.deepEqual(pages.map(text), [`${LONG} of them.`]);
});

test("bold lines become headings when styled or edited, and never in plain output", async () => {
  const html = Buffer.from(`<p><b>Title</b></p><p>${LONG}.</p><p><b>Part</b></p><p>${LONG}.</p>`);
  const [section] = await previewFile(typeFor("html", "docx"), html, "a.html");
  assert.deepEqual(section.blocks.map((b) => b.type + (b.level ?? "")), ["heading1", "paragraph", "heading2", "paragraph"]);
  const plain = await convertFile(typeFor("html", "md"), html, "a.html", {});
  assert.doesNotMatch(plain.buffer.toString(), /^#/m);
  const edited = await convertFile(typeFor("html", "md"), html, "a.html", { edits: [] });
  assert.match(edited.buffer.toString(), /^# Title/m);
});
