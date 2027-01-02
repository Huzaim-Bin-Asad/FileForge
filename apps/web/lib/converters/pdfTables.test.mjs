import "./testHooks.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const { layoutPages, joinPages } = await import("./pdfLayout.ts");
const { previewFile } = await import("./registry.ts");
const { CONVERSION_PAIRS } = await import("./catalog.ts");
const typeFor = (a, b) => CONVERSION_PAIRS.find((p) => p.extensions.includes(a) && p.extensions.includes(b)).type;

/** Each character is half as wide as it is tall. */
const at = (x, y, text, { size = 10, bold = false } = {}) => ({ text, x, right: x + text.length * size * 0.5, y, size, bold, italic: false });
const read = (page) => joinPages(layoutPages([{ height: 800, rules: [], dots: [], ...(Array.isArray(page) ? { pieces: page } : page) }]));
const text = (block) => (block.type === "table" ? JSON.stringify(block.rows) : block.runs.map((r) => r.text).join(""));
const across = (y, x1 = 40, x2 = 400) => ({ x1, x2, y1: y, y2: y });
const upright = (x, y1, y2) => ({ x1: x, x2: x, y1, y2 });
const LONG = "Orders rose in every region this quarter and the east led";
const box = (x1, x2, y1, y2, xs = [], ys = []) => [...[y1, ...ys, y2].map((y) => across(y, x1, x2)), ...[x1, ...xs, x2].map((x) => upright(x, y1, y2))];

test("text running past a ruled table's edge is kept", () => {
  const note = "This is a note that overflows past the line";
  const [table] = read({ pieces: [at(50, 700, "Region"), at(200, 700, "Notes"), at(50, 675, "North"), at(200, 675, note), at(50, 650, "South"), at(200, 650, "Flat")], rules: [across(690), across(665), across(640)] });
  assert.deepEqual(table.rows[1], ["North", note]);
});

test("cells that nearly touch stay apart when a line divides them", () => {
  const rows = [["Region", "Sales"], ["North and West", "100"], ["South", "200"], ["East", "300"]];
  const [table] = read({ pieces: rows.flatMap(([a, b], i) => [at(50, 700 - i * 15, a), at(124, 700 - i * 15, b)]), rules: box(40, 200, 645, 715, [122]) });
  assert.deepEqual(table.rows, rows);
});

test("columns keep their own order when one starts higher, or has a table in it", () => {
  const column = (x, y, word, n = 12) => Array.from({ length: n }, (_, i) => at(x, y - i * 12, `${word}${i} fills the whole of its column`));
  for (const higher of [5, 24]) {
    const words = read([...column(50, 700, "left"), ...column(300, 700 + higher, "right")]).map(text).join(" ");
    assert.match(words, /left0.*left11.*right0.*right11/);
  }
  const grid = [at(55, 590, "a"), at(130, 590, "b"), at(55, 570, "c"), at(130, 570, "d")];
  const blocks = read({ pieces: [...column(50, 700, "top", 8), ...grid, ...column(50, 540, "foot", 8), ...column(300, 700, "right", 22)], rules: box(50, 200, 565, 605, [125], [585]) });
  assert.match(blocks.map(text).join(" "), /top0.*top7.*\[\["a","b"\],\["c","d"\]\].*foot0.*foot7.*right0.*right21/);
});

test("a numbered first column is part of its table", () => {
  const rows = [["No.", "Item", "Qty", "Price"], ["1.", "Desk", "2", "180"], ["2.", "Chair", "4", "45"], ["3.", "Lamp", "1", "20"]];
  assert.deepEqual(read(rows.flatMap((r, i) => r.map((c, j) => at(50 + j * 100, 700 - i * 15, c, { bold: i === 0 })))), [{ type: "table", header: true, rows }]);
});

test("a table inside another's cell is read once", () => {
  const pieces = [at(50, 680, "a"), at(210, 680, "b"), at(50, 620, "c"), at(215, 635, "in1"), at(290, 635, "in2"), at(215, 615, "in3"), at(290, 615, "in4")];
  const blocks = read({ pieces, rules: [...box(40, 400, 600, 700, [200], [660]), ...box(208, 380, 608, 650, [285], [629])] });
  assert.equal(blocks.length, 1);
  assert.equal(text(blocks[0]).match(/in1/g).length, 1);
});

test("ruled tables one under another stay separate", () => {
  const ruled = (top, rows) => ({ pieces: rows.flatMap(([a, b], i) => [at(50, top - i * 20, a, { bold: i === 0 }), at(200, top - i * 20, b, { bold: i === 0 })]), rules: [0, 1, 2].map((i) => across(top - 6 - i * 20)) });
  const one = ruled(700, [["Region", "Notes"], ["North", "Up"], ["South", "Flat"]]);
  const two = ruled(600, [["Item", "Left"], ["Desk", "12"], ["Lamp", "3"]]);
  const blocks = read({ pieces: [...one.pieces, at(50, 625, "Stock by item"), ...two.pieces], rules: [...one.rules, ...two.rules] });
  assert.deepEqual(blocks.map(text), ['[["Region","Notes"],["North","Up"],["South","Flat"]]', "Stock by item", '[["Item","Left"],["Desk","12"],["Lamp","3"]]']);
});

test("narrow columns and wide scripts still make paragraphs", () => {
  assert.deepEqual(read(["Our first shop was", "open for two years", "when the lease ran", "out and we moved."].map((l, i) => at(50, 700 - i * 12, l))).map(text), ["Our first shop was open for two years when the lease ran out and we moved."]);
  const wide = (y, t) => ({ ...at(50, y, t), right: 50 + t.length * 10 });
  assert.equal(read([wide(700, "我们的第一家店开了两年然后搬走了"), wide(688, "后来我们又在城里开了另外两家新店"), wide(676, "现在一共有三家店")]).length, 1);
});

test("a version number can end a heading and an amount cannot", () => {
  const kinds = (line) => read([at(50, 700, line, { bold: true }), at(50, 680, LONG), at(50, 668, LONG)])[0].type;
  assert.equal(kinds("Changes in version 2.0"), "heading");
  assert.equal(kinds("Total 771.00"), "paragraph");
});

test("a page full of lines doesn't hold up the server", () => {
  const pieces = Array.from({ length: 1600 }, (_, i) => at(i % 2 ? 250 : 50, 9000 - (i >> 1) * 11, `cell ${i}`));
  const started = performance.now();
  read({ pieces, rules: Array.from({ length: 400 }, (_, i) => across(9005 - i * 22)) });
  read({ pieces: pieces.slice(0, 600), rules: Array.from({ length: 149 }, (_, i) => across(9005 - i * 22)) });
  assert.ok(performance.now() - started < 3000);
});

test("labels, tabs and lists in cells", async () => {
  const kinds = async (from, source) => (await previewFile(typeFor(from, "docx"), Buffer.from(source), `a.${from}`))[0].blocks.map((b) => b.type);
  assert.deepEqual(await kinds("txt", "To:     Sam\nFrom:   Ada\nDate:   Monday"), ["paragraph"]);
  assert.deepEqual(await kinds("txt", "Name\tAge\nAda\t36"), ["table"]);
  const row = (...cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
  assert.deepEqual(await kinds("html", `<table>${row("Plan", "Price", "Includes")}${row("Basic", "1", "Mail")}${row("Pro", "2", "<ul><li>Mail</li><li>Files</li></ul>")}</table>`), ["table"]);
  assert.deepEqual(await kinds("html", `<h1>Report</h1><p><b>Summary</b></p><p>${LONG} ${LONG}.</p>`), ["heading", "heading", "paragraph"]);
});

test("Word: borders switched off on the table win over its style, wherever the file keeps its text", async () => {
  const D = await import("docx");
  const JSZip = (await import("jszip")).default;
  const table = new D.Table({ rows: [["2020", "Engineer"], ["2017", "Analyst"], ["2015", "Intern"]].map((r) => new D.TableRow({ children: r.map((c) => new D.TableCell({ children: [new D.Paragraph(c)] })) })) });
  const source = await D.Packer.toBuffer(new D.Document({ sections: [{ children: [table] }] }));
  const change = async (edit) => {
    const zip = await JSZip.loadAsync(source);
    await edit(zip);
    return (await previewFile(typeFor("docx", "pdf"), await zip.generateAsync({ type: "nodebuffer" }), "a.docx"))[0].blocks.map((b) => b.type);
  };
  const swap = async (zip, path, edit) => zip.file(path, edit(await zip.file(path).async("string")));
  const sides = (val) => ["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="${val}" w:sz="4" w:color="auto"/>`).join("");
  const style = (zip) => swap(zip, "word/styles.xml", (x) => x.replace("</w:styles>", `<w:style w:type="table" w:styleId="TableGrid"><w:tblPr><w:tblBorders>${sides("single")}</w:tblBorders></w:tblPr></w:style></w:styles>`));
  const useStyle = (own) => (x) => x.replace(/<w:tblPr>.*?<\/w:tblPr>/, `<w:tblPr><w:tblStyle w:val="TableGrid"/>${own}</w:tblPr>`);
  assert.deepEqual(await change(async (zip) => { await style(zip); await swap(zip, "word/document.xml", useStyle("")); }), ["table"]);
  assert.deepEqual(await change(async (zip) => { await style(zip); await swap(zip, "word/document.xml", useStyle(`<w:tblBorders>${sides("none")}</w:tblBorders>`)); }), ["paragraph", "paragraph", "paragraph"]);
  const moved = await change(async (zip) => {
    for (const [from, to] of [["word/document.xml", "word/document2.xml"], ["word/_rels/document.xml.rels", "word/_rels/document2.xml.rels"]]) {
      zip.file(to, await zip.file(from).async("string"));
      zip.remove(from);
    }
    for (const path of ["_rels/.rels", "[Content_Types].xml"]) await swap(zip, path, (x) => x.replace("word/document.xml", "word/document2.xml"));
  });
  assert.deepEqual(moved, ["table"]);
});
