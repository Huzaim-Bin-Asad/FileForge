// Styled output, for every format that has styling. No database or network needed.
import assert from "node:assert/strict";
import { test } from "node:test";
import "./testHooks.mjs";

const { convertFile } = await import("./registry.ts");
const { getTargetsForExtension } = await import("./catalog.ts");
const { READERS } = await import("./readers.ts");
const { WRITERS } = await import("./writers.ts");
const { extractPdfText } = await import("./pdf.ts");
const { DEFAULT_STYLE, STYLED_FORMATS, STYLE_PRESETS, getPresetStyle } = await import("./style.ts");
const { styleSchema } = await import("./styleSchema.ts");
const { styleFromFile } = await import("./styleFromFile.ts");
const ExcelJS = (await import("exceljs")).default;
const JSZip = (await import("jszip")).default;
const { PDFParse } = await import("pdf-parse");

const typeFor = (from, to) => getTargetsForExtension(from).find((t) => t.targetExt === to).type;
const convert = async (from, to, buffer, style) => (await convertFile(typeFor(from, to), buffer, `my file.${from}`, { style })).buffer;
const words = (sections) =>
  sections.flatMap((s) => [s.title ?? "", ...s.blocks.map((b) => (b.type === "table" ? b.rows.flat().join(" ") : b.runs.map((r) => r.text).join("")))]).join(" ");
const part = async (buffer, path) => (await JSZip.loadAsync(buffer)).file(path).async("string");

const SAMPLE = [{ blocks: [
  { type: "heading", level: 1, runs: [{ text: "Harbour survey" }] },
  { type: "paragraph", runs: [{ text: "Levels rose at " }, { text: "every", bold: true }, { text: " station & quay." }] },
  { type: "item", ordered: false, index: 1, depth: 0, runs: [{ text: "Bring boots" }] },
  { type: "table", header: false, rows: [["Station", "2025"], ["North pier", "1.42"], ["Quai d’Été", "007"]] },
] }];
const EXPECTED = ["Harbour survey", "every", "& quay.", "Bring boots", "Station", "North pier", "1.42", "007"];
const STYLE = { ...DEFAULT_STYLE, font: "georgia", fontSize: 13, textColor: "#101112", headingColor: "#aa0011", headerFill: "#00bb22", headerText: "#fefefe", bandFill: "#dddd33", borderColor: "#123456", background: "#fafbfc" };

test("every ready-made style is valid for every format", () => {
  for (const { key } of STYLE_PRESETS) for (const format of STYLED_FORMATS) assert.ok(styleSchema.safeParse(getPresetStyle(key, format)).success);
  assert.equal(getPresetStyle("nope", "pdf"), null);
});

test("values that could break out of CSS or XML are refused", () => {
  for (const bad of ["red", "#fff", "#12345g", '#123456"/><x', "#123456;}"]) assert.equal(styleSchema.safeParse({ ...STYLE, textColor: bad }).success, false);
  assert.equal(styleSchema.safeParse({ ...STYLE, font: "Comic Sans" }).success, false);
  assert.equal(styleSchema.safeParse({ ...STYLE, fontSize: 500 }).success, false);
});

for (const from of ["pdf", "docx", "xlsx", "pptx", "epub", "html", "md", "txt"]) {
  test(`${from} keeps its words in every styled format`, async () => {
    // Without full gridlines, or only the table would be read from the PDF into Excel.
    const source = Buffer.from(await WRITERS[from](SAMPLE, "sample", from === "pdf" ? DEFAULT_STYLE : undefined));
    for (const to of STYLED_FORMATS.filter((f) => f !== from)) {
      const out = await convert(from, to, source, STYLE);
      const text = (to === "pdf" ? await extractPdfText(out) : words(await READERS[to](out))).replace(/\s+/g, " ");
      for (const word of EXPECTED) assert.ok(text.includes(word), `${from} → ${to} lost "${word}": ${text}`);
    }
  });
}

test("text and Markdown ignore a style", async () => {
  const html = Buffer.from("<h1>Hi</h1><p>there</p>");
  for (const to of ["md", "txt"]) assert.deepEqual(await convert("html", to, html, STYLE), await convert("html", to, html));
});

test("Excel: colors, stripes, frozen header, filters and number formats", async () => {
  const csv = Buffer.from("Name\tTotal\nPier\t1.50\nQuay\t2\nDock\t3\n");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await convert("txt", "xlsx", csv, { ...STYLE, filters: true, borders: "all" }));
  const sheet = book.worksheets[0];
  const a1 = sheet.getCell("A1");
  assert.equal(a1.fill.fgColor.argb, "FF00BB22");
  assert.equal(a1.font.color.argb, "FFFEFEFE");
  assert.equal(a1.font.name, "Georgia");
  assert.equal(sheet.getCell("A2").fill?.fgColor, undefined);
  assert.equal(sheet.getCell("A3").fill.fgColor.argb, "FFDDDD33");
  assert.equal(sheet.getCell("B2").numFmt, "0.00");
  assert.equal(sheet.getCell("B2").border.left.color.argb, "FF123456");
  assert.equal(sheet.views[0].ySplit, 1);
  assert.equal(sheet.autoFilter, "A1:B4");

  const off = new ExcelJS.Workbook();
  await off.xlsx.load(await convert("txt", "xlsx", csv, { ...STYLE, firstRowHeader: false }));
  assert.notEqual(off.worksheets[0].getCell("A1").font.bold, true);
  assert.notEqual(off.worksheets[0].views?.[0]?.state, "frozen");
});

test("Word, PowerPoint, HTML and EPUB carry the style's colors and font", async () => {
  const md = Buffer.from("# Title\n\nText\n\n| A | B |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |\n");
  const docx = await convert("md", "docx", md, { ...STYLE, pageSize: "letter", margins: "wide" });
  const styles = await part(docx, "word/styles.xml");
  const body = await part(docx, "word/document.xml");
  assert.match(styles, /AA0011/);
  assert.match(styles, /Georgia/);
  assert.match(body, /w:fill="00BB22"/);
  assert.match(body, /w:fill="DDDD33"/);
  assert.match(body, /w:w="12240"/);
  const pptx = await convert("md", "pptx", md, STYLE);
  const slide = await part(pptx, "ppt/slides/slide1.xml");
  for (const hex of ["AA0011", "101112", "00BB22", "FEFEFE", "DDDD33"]) assert.match(slide, new RegExp(hex));
  assert.match(slide, /Georgia/);
  assert.match((await convert("md", "html", md, STYLE)).toString(), /th \{ background: #00bb22; color: #fefefe \}/);
  const epub = await convert("md", "epub", md, STYLE);
  assert.match(await part(epub, "OEBPS/style.css"), /#aa0011/);
  assert.match(await part(epub, "OEBPS/content.opf"), /href="style\.css" media-type="text\/css"/);
  assert.match(await part(epub, "OEBPS/chapter1.xhtml"), /rel="stylesheet"/);
});

test("PDF: long tables repeat their header, very tall and very wide ones still fit", async () => {
  const pages = async (sections, style = DEFAULT_STYLE) => {
    const parser = new PDFParse({ data: Buffer.from(await WRITERS.pdf(sections, "t", style)) });
    try {
      return (await parser.getText()).pages.map((p) => p.text);
    } finally {
      await parser.destroy();
    }
  };
  const table = (rows) => [{ blocks: [{ type: "table", header: true, rows }] }];
  const long = await pages(table([["Station", "Level"], ...Array.from({ length: 120 }, (_, i) => [`S${i}`, `${i}`])]));
  assert.ok(long.length > 2);
  for (const text of long) assert.match(text, /Station/);
  assert.match(long.at(-1), /S119/);
  assert.match(long[0], new RegExp(`1 / ${long.length}`));

  const tall = await pages(table([["A", "B"], ["word ".repeat(4000), "x"]]));
  assert.equal(tall.join(" ").match(/word/g).length, 4000);
  const wide = await pages(table([Array.from({ length: 40 }, (_, i) => `c${i}`), Array.from({ length: 40 }, (_, i) => `v${i}`)]));
  assert.match(wide.join(" "), /v39/);
  const unbroken = await pages([{ blocks: [{ type: "paragraph", runs: [{ text: "x".repeat(9000) }] }] }]);
  assert.equal(unbroken.join("").match(/x/g).length, 9000);
});

test("a style can be read back from the files it made", async () => {
  const md = Buffer.from("# Title\n\nText\n\n| A | B |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |\n");
  const keys = ["font", "fontSize", "textColor", "headerFill", "headerText", "banded", "bandFill", "borders", "borderColor"];
  const pick = (style, names = keys) => Object.fromEntries(names.map((k) => [k, style[k]]));
  const xlsx = await styleFromFile(await convert("txt", "xlsx", Buffer.from("A\tB\n1\t2\n3\t4\n"), STYLE), "xlsx");
  assert.deepEqual(pick(xlsx), pick(STYLE));
  assert.equal(xlsx.freezeHeader, true);
  const docx = await styleFromFile(await convert("md", "docx", md, { ...STYLE, margins: "wide", pageSize: "letter" }), "docx");
  assert.deepEqual(pick(docx, [...keys, "headingColor", "margins", "pageSize"]), pick({ ...STYLE, margins: "wide", pageSize: "letter" }, [...keys, "headingColor", "margins", "pageSize"]));
  const pptx = await styleFromFile(await convert("md", "pptx", md, STYLE), "pptx");
  assert.equal(pptx.font, "georgia");
  assert.equal(pptx.background, STYLE.background);
  for (const style of [xlsx, docx, pptx]) assert.ok(styleSchema.safeParse(style).success);
  await assert.rejects(styleFromFile(Buffer.from("not a zip"), "xlsx"), /couldn’t read the style/);
  await assert.rejects(styleFromFile(await convert("md", "docx", md), "xlsx"), /couldn’t read the style/);
});
