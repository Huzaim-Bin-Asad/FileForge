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
const read = (...pages) => joinPages(layoutPages(pages.map((page) => ({ height: 800, rules: [], dots: [], ...(Array.isArray(page) ? { pieces: page } : page) }))));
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

const across = (y, x1 = 40, x2 = 400) => ({ x1, x2, y1: y, y2: y });
const upright = (x, y1, y2) => ({ x1: x, x2: x, y1, y2 });
const types = (blocks) => blocks.map((b) => b.type);

test("dates at the right, labels, contents and addresses are text, not tables", () => {
  const pairs = (rows) => read(rows.flatMap(([a, b], i) => [at(50, 700 - i * 14, a), at(400, 700 - i * 14, b)]));
  const cv = pairs([["Example Ltd", "London"], ["Engineer", "2019 to 2021"], ["Sample Inc", "Leeds"], ["Analyst", "2017 to 2019"]]);
  assert.deepEqual(cv.map(text), ["Example Ltd London", "Engineer 2019 to 2021", "Sample Inc Leeds", "Analyst 2017 to 2019"]);
  assert.deepEqual(new Set(types(pairs([["Name:", "Ada"], ["Born:", "1990"], ["Job:", "Engineer"], ["Town:", "Bath"]]))), new Set(["paragraph"]));
  assert.ok(!types(pairs([["Introduction", "1"], ["Method", "8"], ["Results", "15"], ["Discussion", "22"]])).includes("table"));
  const block = (x, lines) => lines.map((l, i) => at(x, 700 - i * 12, l, { bold: i === 0 }));
  const addresses = read([...block(50, ["Bill to", "Example Ltd", "1 Sample St", "London"]), ...block(300, ["Ship to", "Sample Inc", "9 Other Rd", "Leeds"]), at(50, 600, LONG)]);
  assert.deepEqual(addresses.slice(0, 8).map(text), ["Bill to", "Example Ltd", "1 Sample St", "London", "Ship to", "Sample Inc", "9 Other Rd", "Leeds"]);
});

test("a boxed grid is a table whatever it holds, and a box or ruled headings are not", () => {
  const pieces = [at(50, 690, "Founded"), at(210, 690, "1998"), at(50, 660, "Based in"), at(210, 660, "London, and"), at(210, 648, "also in Leeds")];
  const grid = [across(705), across(680), across(640), upright(40, 640, 705), upright(200, 640, 705), upright(400, 640, 705)];
  assert.deepEqual(read({ pieces, rules: grid }), [{ type: "table", header: false, rows: [["Founded", "1998"], ["Based in", "London, and also in Leeds"]] }]);
  assert.deepEqual(types(read({ pieces: [at(50, 690, LONG)], rules: [across(705), across(680), upright(40, 680, 705), upright(400, 680, 705)] })), ["paragraph"]);
  const cv = [at(50, 700, "Work", { size: 14 }), at(50, 680, "Example Ltd"), at(350, 680, "2020"), at(50, 660, LONG), at(50, 630, "School", { size: 14 }), at(50, 610, "Bath"), at(350, 610, "2013"), at(50, 580, "Skills", { size: 14 }), at(50, 560, LONG)];
  assert.ok(!types(read({ pieces: cv, rules: [across(695), across(625), across(575)] })).includes("table"));
});

test("a line under each row makes a table, headings included", () => {
  const pieces = [at(50, 700, "Region"), at(200, 700, "Notes"), at(50, 675, "North"), at(200, 675, "Up on last year, with"), at(200, 663, "more to come"), at(50, 640, "South"), at(200, 640, "Flat")];
  const [table] = read({ pieces, rules: [across(693), across(655), across(632)] });
  assert.deepEqual(table.rows, [["Region", "Notes"], ["North", "Up on last year, with more to come"], ["South", "Flat"]]);
});

test("a small shape beside text is its bullet", () => {
  const blocks = read({ pieces: [at(60, 700, "Open a depot"), at(80, 685, "In Leeds")], dots: [{ x: 50, y: 703 }, { x: 70, y: 688 }] });
  assert.deepEqual(blocks.map((b) => [b.type, b.depth, text(b)]), [["item", 0, "Open a depot"], ["item", 1, "In Leeds"]]);
});

test("HTML and text laid out with tables or spaces stay text", async () => {
  const kinds = async (from, source) => types((await previewFile(typeFor(from, "docx"), Buffer.from(source), `a.${from}`))[0].blocks);
  assert.deepEqual(await kinds("html", "<table><tr><td><h1>News</h1><p>Hi</p></td><td><ul><li>One</li></ul></td></tr><tr><td>a</td><td>b</td></tr></table>"), ["heading", "paragraph", "item", "paragraph", "paragraph"]);
  assert.deepEqual(await kinds("html", '<table role="presentation"><tr><td>a</td><td>b</td></tr><tr><td><table><tr><th>x</th><th>y</th></tr><tr><td>1</td><td>2</td></tr></table></td></tr></table>'), ["paragraph", "paragraph", "table"]);
  assert.deepEqual(await kinds("html", "<table><tr><td>Item</td><td>Price</td></tr><tr><td>Desk</td><td>180</td></tr></table>"), ["table"]);
  assert.deepEqual(await kinds("txt", "To:     Sam\nFrom:   Ada\n\nA line  with a gap\nand  another"), ["paragraph", "paragraph"]);
  assert.deepEqual(await kinds("txt", "Item      Left\nDesk      12\nChair     4"), ["table"]);
});

test("Word tables without borders that arrange the page become text, and real ones stay", async () => {
  const D = await import("docx");
  const none = { style: D.BorderStyle.NONE, size: 0, color: "auto" };
  const bare = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  const P = (t, more) => new D.Paragraph({ text: t, ...more });
  const table = (rows, borders) =>
    new D.Table({ ...(borders && { borders }), rows: rows.map((r) => new D.TableRow({ children: r.map((c) => new D.TableCell({ children: Array.isArray(c) ? c : [P(c)] })) })) });
  const blocks = async (...children) =>
    (await previewFile(typeFor("docx", "pdf"), await D.Packer.toBuffer(new D.Document({ sections: [{ children }] })), "a.docx"))[0].blocks;
  const cv = await blocks(table([[[P("Skills", { heading: "Heading2" }), P("Planning", { bullet: { level: 0 } })], [P("Work", { heading: "Heading2" }), P("Example Ltd")]]], bare), table([["2020", "Engineer"], ["2017", "Analyst"]], bare));
  assert.deepEqual(cv.map((b) => `${b.type} ${text(b)}`), ["heading Skills", "item Planning", "heading Work", "paragraph Example Ltd", "paragraph 2020 Engineer", "paragraph 2017 Analyst"]);
  const real = await blocks(table([["Item", "Price"], ["Desk", "180"]]), table([["a", "b", "c"], ["1", "2", "3"], ["4", "5", "6"]], bare));
  assert.deepEqual(types(real), ["table", "table"]);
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
