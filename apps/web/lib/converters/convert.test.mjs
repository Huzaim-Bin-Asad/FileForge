// Every pair of formats, both ways, on a small document. No database or network needed.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// The app's imports leave out ".ts", which Next resolves and Node doesn't. Node
// also can't see the named exports of these CommonJS packages, so list them.
const NAMED = { "pdf-lib": "PDFDocument, StandardFonts, rgb" };
registerHooks({
  resolve(specifier, context, next) {
    if (NAMED[specifier]) {
      const { url } = next(specifier, context);
      const code = `import m from ${JSON.stringify(url)}; export const { ${NAMED[specifier]} } = m;`;
      return { url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true };
    }
    const ours = !context.parentURL?.includes("/node_modules/") && /^\.\.?\/[^.]+$/.test(specifier);
    return next(ours ? `${specifier}.ts` : specifier, context);
  },
});

const { convertFile } = await import("./registry.ts");
const { CONVERSION_PAIRS, getTargetsForExtension } = await import("./catalog.ts");
const { READERS } = await import("./readers.ts");
const { WRITERS } = await import("./writers.ts");
const { extractPdfText } = await import("./pdf.ts");
const { htmlToBlocks } = await import("./markup.ts");
const { markdownToBlocks } = await import("./markdownReader.ts");

const FORMATS = ["pdf", "docx", "xlsx", "pptx", "epub", "html", "md", "txt"];
const typeFor = (from, to) => getTargetsForExtension(from).find((t) => t.targetExt === to).type;
const convert = (from, to, buffer) => convertFile(typeFor(from, to), buffer, `my file.${from}`);
const words = (sections) =>
  sections
    .flatMap((s) => [s.title ?? "", ...s.blocks.map((b) => (b.type === "table" ? b.rows.flat().join(" ") : b.runs.map((r) => r.text).join("")))])
    .join(" ")
    .replace(/\s+/g, " ");

const SAMPLE = [
  {
    blocks: [
      { type: "heading", level: 1, runs: [{ text: "Harbour survey" }] },
      { type: "paragraph", runs: [{ text: "Levels rose at " }, { text: "every", bold: true }, { text: " station & quay." }] },
      { type: "item", ordered: false, index: 1, depth: 0, runs: [{ text: "Bring boots" }] },
      { type: "item", ordered: false, index: 2, depth: 1, runs: [{ text: "Waterproof ones" }] },
      { type: "table", header: true, rows: [["Station", "2025"], ["North pier", "1.42"], ["Quai d’Été", "007"]] },
    ],
  },
];
const EXPECTED = ["Harbour survey", "every", "& quay.", "Bring boots", "Waterproof ones", "Station", "North pier", "1.42", "007"];

test("every format converts to every other", () => {
  assert.equal(CONVERSION_PAIRS.length, 28);
  assert.equal(new Set(CONVERSION_PAIRS.map((p) => p.type)).size, 28);
  for (const ext of FORMATS) assert.deepEqual(getTargetsForExtension(ext).map((t) => t.targetExt), FORMATS.filter((f) => f !== ext));
  assert.equal(getTargetsForExtension("HTM").length, 7);
  assert.equal(getTargetsForExtension("zip").length, 0);
});

for (const from of FORMATS.slice(1)) {
  test(`${from} keeps its words in every format`, async () => {
    const source = Buffer.from(await WRITERS[from](SAMPLE, "sample"));
    for (const to of FORMATS.filter((f) => f !== from)) {
      const result = await convert(from, to, source);
      assert.equal(result.filename, `my file.${to}`);
      const text = to === "pdf" ? (await extractPdfText(result.buffer)).replace(/\s+/g, " ") : words(await READERS[to](result.buffer));
      for (const part of EXPECTED) assert.ok(text.includes(part), `${from} → ${to} lost "${part}": ${text}`);
    }
  });
}

test("a table stays a table wherever the format has them", async () => {
  for (const from of FORMATS.slice(1)) {
    const source = Buffer.from(await WRITERS[from](SAMPLE, "sample"));
    for (const to of ["docx", "xlsx", "pptx", "epub", "html"]) {
      if (to === from) continue;
      const sections = await READERS[to]((await convert(from, to, source)).buffer);
      const rows = sections.flatMap((s) => s.blocks).flatMap((b) => (b.type === "table" ? b.rows : []));
      assert.ok(rows.some((row) => row[0] === "North pier" && row[1] === "1.42"), `${from} → ${to}`);
    }
  }
});

test("HTML: nested lists, merged cells, hidden parts and unsafe links", () => {
  const blocks = htmlToBlocks(`<head><title>No</title><style>p{}</style></head><h2>One<br>two</h2>
    <ul><li>a<ol start=3><li>b</ol><li>c</ul><script>alert("</p>")</script>
    <p>1 < 2 &amp; caf&eacute; &#x1F600; <a href="javascript:x()">bad</a> <a href='https://x.test/?a=1&amp;b=2'>good</a>
    <table><tr><th rowspan=2>A<th colspan=2>B<tr><td>1<td>2</table><pre>  x
    y</pre>`);
  assert.deepEqual(blocks.map((b) => b.type), ["heading", "item", "item", "item", "paragraph", "table", "paragraph"]);
  assert.deepEqual(blocks.slice(1, 4).map((b) => [b.ordered, b.index, b.depth]), [[false, 1, 0], [true, 3, 1], [false, 2, 0]]);
  assert.equal(blocks[4].runs.map((r) => r.text).join(""), "1 < 2 & café 😀 bad good");
  assert.deepEqual(blocks[4].runs.map((r) => r.href), [undefined, "https://x.test/?a=1&b=2"]);
  assert.deepEqual(blocks[5].rows, [["A", "B", ""], ["", "1", "2"]]);
  assert.equal(blocks[6].runs[0].text, "  x\n    y");
});

test("Markdown survives a round trip, including characters that mean something in it", async () => {
  const tricky = "1. not a list, *stars*, snake_case, _x_, [brackets](y), <b>, a|b, &amp; and C:\\dir";
  const sections = [{ blocks: [
    { type: "paragraph", runs: [{ text: tricky }] },
    { type: "paragraph", runs: [{ text: "# not a heading\n- not a bullet" }] },
    { type: "paragraph", runs: [{ text: "a " }, { text: "bold ", bold: true }, { text: "link", href: "https://x.test/a_(b)" }] },
    { type: "table", header: true, rows: [["a|b", "c"], ["1\n2", "*"]] },
    { type: "paragraph", pre: true, runs: [{ text: "if (x) {\n    ```\n}" }] },
  ] }];
  const [{ blocks }] = READERS.md(await WRITERS.md(sections));
  assert.equal(blocks[0].runs[0].text, tricky);
  assert.equal(blocks[1].runs[0].text, "# not a heading\n- not a bullet");
  assert.equal(blocks[2].runs.find((r) => r.bold).text, "bold");
  assert.equal(blocks[2].runs.at(-1).href, "https://x.test/a_%28b%29");
  assert.deepEqual(blocks[3].rows, [["a|b", "c"], ["1\n2", "*"]]);
  assert.equal(blocks[4].runs[0].text, "if (x) {\n    ```\n}");
});

test("Markdown: wrapped items, quotes, setext headings and unpaired marks", () => {
  const blocks = markdownToBlocks("Title\n=====\n\n> quoted\n> text\n\n- one\n  more\n- two\n\n2 * 3 * 4 and **open\n\n***\n![pic](a.png)\n");
  assert.deepEqual(blocks.map((b) => [b.type, b.runs.map((r) => r.text).join("")]), [
    ["heading", "Title"], ["paragraph", "quoted text"], ["item", "one more"], ["item", "two"], ["paragraph", "2 * 3 * 4 and **open"],
  ]);
});

test("Excel keeps numbers as numbers and codes as text", async () => {
  const { buffer } = await convert("txt", "xlsx", Buffer.from("Name\tCode\tTotal\nPier\t007\t42\nQuay\t1.50\t-3.5\n"));
  const ExcelJS = (await import("exceljs")).default;
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer);
  assert.deepEqual(book.worksheets[0].getRow(2).values.slice(1), ["Pier", "007", 42]);
  assert.deepEqual(book.worksheets[0].getRow(3).values.slice(1), ["Quay", 1.5, -3.5]);
  assert.equal(book.worksheets[0].getCell("B3").numFmt, "0.00");
});

test("a long document runs over several slides, and a very long one is refused", async () => {
  const paragraph = "word ".repeat(120).trim();
  const long = await READERS.pptx((await convert("txt", "pptx", Buffer.from(Array(20).fill(paragraph).join("\n\n")))).buffer);
  assert.ok(long.length > 5);
  assert.equal(words(long).match(/word/g).length, 2400);
  await assert.rejects(convert("txt", "docx", Buffer.from("a\n".repeat(60_000))), /too long to convert to Word/);
  await assert.rejects(convert("txt", "pptx", Buffer.from(Array(9000).fill(paragraph).join("\n\n"))), /500 slides/);
});

test("empty and unreadable files are explained", async () => {
  await assert.rejects(convert("html", "md", Buffer.from("<img src=x>")), /no text/);
  await assert.rejects(convert("docx", "html", Buffer.from("not a zip")), /couldn’t be opened/);
  await assert.rejects(convertFile("word-excel", Buffer.from("x"), "a.txt"), /doesn't match/);
});
