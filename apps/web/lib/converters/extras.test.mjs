import "./testHooks.mjs";
import assert from "node:assert/strict";
import { deflateSync, crc32 } from "node:zlib";
import { test } from "node:test";
import JSZip from "jszip";
import ExcelJS from "exceljs";
import { PDFDocument, PDFName } from "pdf-lib";
import { PDFParse } from "pdf-parse";

const { convertFile, previewFile } = await import("./index.ts");
const { CONVERSION_PAIRS } = await import("./catalog.ts");
const { editsSchema } = await import("./applyEdits.ts");
const { readImageFile } = await import("./imageFile.ts");
const { readExtras, readImages } = await import("./readExtras.ts");
const { applyLook, lookBetween, joinRuns } = await import("../runs.ts");

const typeFor = (a, b) => CONVERSION_PAIRS.find((p) => p.extensions.includes(a) && p.extensions.includes(b)).type;

function png(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [size, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, crc]);
  };
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0]);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  const rows = Buffer.alloc((width * 3 + 1) * height, 120);
  for (let y = 0; y < height; y++) rows[y * (width * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}
const picture = readImageFile(png(40, 20));
const images = new Map([["pic", picture]]);

const MD = Buffer.from("# First part\n\nOpening words.\n\n## Second part\n\nMore words.\n");
const edits = editsSchema.parse([
  {
    section: 0,
    seen: 4,
    blocks: [
      0,
      { type: "paragraph", align: "center", runs: [{ text: "Loud", bold: true, underline: true, color: "#cc0000", highlight: "#ffff00", size: 1.5 }, { text: " gone", strike: true }, { text: " site", href: "https://example.com/" }] },
      { type: "paragraph", quote: true, runs: [{ text: "Quoted words" }] },
      { type: "item", ordered: false, index: 1, depth: 0, checked: true, runs: [{ text: "Done thing" }] },
      { type: "item", ordered: false, index: 2, depth: 0, checked: false, runs: [{ text: "Open thing" }] },
      { type: "rule" },
      { type: "image", image: "pic", width: 50, align: "center", alt: "A gray box", caption: "Box caption" },
      { type: "table", of: null, header: true, rows: [["Name", "Age"], ["Ada", "36"]], seen: 0 },
      { type: "break" },
      1, 2, 3,
    ],
  },
]);
const extras = {
  cover: { title: "The Cover", subtitle: "Sub line", author: "Ada", date: "May 2026" },
  contents: true, header: "Head words", footer: "Foot words", logo: picture, landscape: true, pageNumbers: "center",
};
const make = (type, options) => convertFile(type, MD, "a.md", { edits, images, extras, ...options });
const pdfText = async (buffer, password) => {
  const parser = new PDFParse({ data: new Uint8Array(buffer), password });
  try {
    return (await parser.getText()).text;
  } finally {
    await parser.destroy();
  }
};
const ALL = ["Loud", "gone", "site", "Quoted words", "Done thing", "Open thing", "Box caption", "Ada", "Second part", "More words."];
const hasAll = (text, words = ALL) => words.forEach((word) => assert.ok(text.includes(word), `missing "${word}"`));

test("a PDF gets everything that can be added", async () => {
  const { buffer } = await make("pdf-markdown", { extras: { ...extras, watermark: "DRAFT" } });
  const text = await pdfText(buffer);
  hasAll(text, [...ALL, "The Cover", "Sub line", "Contents", "Head words", "Foot words", "DRAFT"]);
  const doc = await PDFDocument.load(buffer);
  const pages = doc.getPages();
  assert.equal(pages.length, 4, "cover, contents, and a page on each side of the break");
  assert.ok(pages.every((page) => page.getWidth() > page.getHeight()));
  const links = pages.flatMap((page) => page.node.Annots()?.asArray().map((ref) => doc.context.lookup(ref)) ?? []);
  assert.ok(links.some((link) => String(link).includes("example.com")));
  assert.ok(links.filter((link) => link.has(PDFName.of("Dest")) || String(link).includes("GoTo")).length >= 2, "contents lead somewhere");
});

test("a locked PDF opens with its password only", async () => {
  const { buffer } = await make("pdf-markdown", { extras: { password: "pässword 1" } });
  hasAll(await pdfText(buffer, "pässword 1"));
  await assert.rejects(pdfText(buffer), /password/i);
  await assert.rejects(pdfText(buffer, "wrong"), /password/i);
  assert.ok(!buffer.includes("pässword 1"));
});

test("another PDF's pages go at the end, and a broken one is explained", async () => {
  const other = await convertFile("pdf-markdown", Buffer.from("Attached words"), "b.md");
  const { buffer } = await make("pdf-markdown", { extras: { attachments: [new Uint8Array(other.buffer)], password: "x" } });
  assert.ok((await pdfText(buffer, "x")).includes("Attached words"));
  await assert.rejects(make("pdf-markdown", { extras: { attachments: [new Uint8Array([1, 2, 3])] } }), /couldn’t be opened/);
  const damaged = new Uint8Array(Buffer.from("%PDF-1.7\nnothing in here"));
  await assert.rejects(make("pdf-markdown", { extras: { attachments: [damaged] } }), /couldn’t be opened/);
  const locked = await make("pdf-markdown", { extras: { password: "x" } });
  await assert.rejects(make("pdf-markdown", { extras: { attachments: [new Uint8Array(locked.buffer)] } }), /couldn’t be opened/);
});

test("a Word file gets everything that can be added", async () => {
  const zip = await JSZip.loadAsync((await make("word-markdown")).buffer);
  const xml = await zip.file("word/document.xml").async("string");
  hasAll(xml, [...ALL, "The Cover", "Contents", "☑", "☐", "<w:strike/>", "<w:u ", 'w:val="CC0000"'.toLowerCase().slice(0, 5), "<w:drawing>", 'w:type="page"', "w:bookmarkStart", 'w:orient="landscape"', "<w:titlePg/>"]);
  const parts = Object.keys(zip.files);
  const read = async (pattern) => (await Promise.all(parts.filter((p) => pattern.test(p)).map((p) => zip.file(p).async("string")))).join("");
  assert.match(await read(/^word\/header\d/), /Head words/);
  assert.match(await read(/^word\/footer\d/), /Foot words[\s\S]*PAGE/);
  assert.ok(parts.some((p) => /^word\/media\/.+\.png$/.test(p)));
  const size = /<w:pgSz [^>]+>/.exec(xml)[0];
  const [w, h] = ["w:w", "w:h"].map((name) => Number(new RegExp(`${name}="(\\d+)"`).exec(size)[1]));
  assert.ok(w > h, size);
});

test("slides get everything that can be added", async () => {
  const zip = await JSZip.loadAsync((await make("powerpoint-markdown")).buffer);
  const names = Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p));
  const all = (await Promise.all(names.map((p) => zip.file(p).async("string")))).join("");
  hasAll(all, [...ALL, "The Cover", "<p:pic>", 'strike="sngStrike"', 'u="sng"']);
  const layouts = (await Promise.all(Object.keys(zip.files).filter((p) => /slideLayout\d+\.xml$/.test(p)).map((p) => zip.file(p).async("string")))).join("");
  hasAll(layouts, ["Foot words"]);
});

test("web pages and e-books hold the pictures and the looks", async () => {
  const html = (await make("html-markdown")).buffer.toString();
  hasAll(html, [...ALL, "The Cover", 'href="#part-1"', 'id="part-1"', "<blockquote>", "<hr/>", "data:image/png;base64,", 'alt="A gray box"', "color: #cc0000", "text-align: center"]);
  const zip = await JSZip.loadAsync((await make("epub-markdown")).buffer);
  const files = Object.keys(zip.files);
  assert.ok(files.includes("OEBPS/image1.png"));
  assert.match(await zip.file(files.find((f) => f.endsWith(".opf"))).async("string"), /image1\.png" media-type="image\/png"/);
  const chapters = (await Promise.all(files.filter((f) => f.endsWith(".xhtml")).map((f) => zip.file(f).async("string")))).join("");
  hasAll(chapters, [...ALL, 'src="image1.png"']);
});

test("plain formats keep the words and leave out what they can't hold", async () => {
  const word = (await make("word-markdown", { edits: undefined, extras: undefined })).buffer;
  const added = { edits: [{ section: 0, seen: 99, blocks: edits[0].blocks.filter((b) => typeof b !== "number") }], images };
  const words = ALL.filter((word) => !["Second part", "More words."].includes(word));
  const text = (await convertFile("word-txt", word, "a.docx", added)).buffer.toString();
  hasAll(text, [...words, "[x] Done thing", "[ ] Open thing", "-----"]);
  const md = await convertFile("word-markdown", word, "a.docx", added);
  hasAll(md.buffer.toString(), ["~~", "> Quoted words", "- [x] Done thing", "- [ ] Open thing", "---", "Box caption"]);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load((await make("excel-markdown")).buffer);
  assert.ok(book.worksheets[0].rowCount > 5);
});

test("columns can be added, moved and removed without sending the rows", async () => {
  const csv = Buffer.from("| a | b | c |\n|---|---|---|\n| 1 | 2 | 3 |\n| 4 | 5 | 6 |\n");
  const shown = await previewFile("html-markdown", csv, "t.md");
  assert.equal(shown[0].blocks[0].type, "table");
  const html = async (columns, rows) => (await convertFile("html-markdown", csv, "t.md", { edits: [{ section: 0, seen: 1, blocks: [{ type: "table", of: 0, columns, rows, seen: 3 }] }] })).buffer.toString().replace(/<[^>]+>|\s+/g, " ").replace(/ +/g, " ");
  assert.match(await html([2, null, 0], [0, 1, 2]), /c a 3 1 6 4/);
  assert.match(await html([1], [0, ["x"], 2]), /b x 5/);
  await assert.rejects(html([7], [0]), (err) => err.status === 400);
  await assert.rejects(html([0], [["x", "y"]]), (err) => err.status === 400);
});

test("bad pictures and settings are refused", async () => {
  await assert.rejects(make("pdf-markdown", { images: new Map() }), (err) => err.status === 400);
  assert.equal(readImageFile(Buffer.from("<svg/>")), null);
  await assert.rejects(readImages([new File(["nope"], "x")]), (err) => err.status === 400);
  assert.equal((await readImages([new File([png(3, 2)], "x")])).get("x").width, 3);
  await assert.rejects(readExtras('{"logo":"zz"}', "pdf", new Map(), []), (err) => err.status === 400);
  await assert.rejects(readExtras("{", "pdf", new Map(), []), (err) => err.status === 400);
  assert.deepEqual(await readExtras('{"watermark":"W","footer":" a  b "}', "docx", new Map(), []), { footer: "a b" });
  assert.throws(() => editsSchema.parse([{ section: 0, seen: 0, blocks: [{ type: "paragraph", runs: [{ text: "x", color: "red;}" }] }] }]));
});

test("part of a text changes its look without touching the rest", () => {
  const runs = [{ text: "one " }, { text: "two", bold: true }, { text: " three" }];
  const bold = applyLook(runs, 0, 7, { bold: true });
  assert.deepEqual(bold, [{ text: "one two", bold: true }, { text: " three" }]);
  assert.deepEqual(lookBetween(bold, 0, 7), { bold: true });
  assert.deepEqual(lookBetween(bold, 0, 9), {});
  assert.deepEqual(joinRuns(applyLook(bold, 0, 7, { bold: undefined })).map((r) => r.text), ["one two three"]);
});

test("plain Office files use Microsoft's own default fonts", async () => {
  const open = async (to, name) => JSZip.loadAsync((await convertFile(typeFor("md", to), MD, "a.md", {})).buffer).then((zip) => zip.file(name).async("string"));
  const word = await open("docx", "word/styles.xml");
  assert.match(word, /w:ascii="Aptos"/);
  assert.match(word, /w:styleId="Heading1"[\s\S]*?w:ascii="Aptos Display"/);
  const slides = await open("pptx", "ppt/theme/theme1.xml");
  assert.match(slides, /<a:majorFont><a:latin typeface="Aptos Display"/);
  assert.match(slides, /<a:minorFont><a:latin typeface="Aptos"/);
  assert.match(await open("xlsx", "xl/styles.xml"), /Aptos Narrow/);
});

test("a font set on part of the text, and empty lines between, reach every format", async () => {
  const change = (text) =>
    editsSchema.parse([{ section: 0, seen: 4, blocks: [{ type: "paragraph", runs: [{ text, font: "consolas", size: 2 }] }, { type: "paragraph", runs: [] }, { type: "paragraph", runs: [] }, { type: "paragraph", runs: [{ text: "Below" }] }, { type: "paragraph", runs: [] }] }]);
  assert.throws(() => editsSchema.parse([{ section: 0, seen: 0, blocks: [{ type: "paragraph", runs: [{ text: "x", font: "x;}" }] }] }]));
  const convert = (to) => convertFile(typeFor("md", to), MD, "a.md", { edits: change("Code words") });

  const html = (await convert("html")).buffer.toString();
  assert.match(html, /font-family: Consolas/);
  assert.equal(html.match(/<p><br\/><\/p>/g).length, 2);
  const word = await JSZip.loadAsync((await convert("docx")).buffer).then((zip) => zip.file("word/document.xml").async("string"));
  assert.match(word, /w:ascii="Consolas"/);
  const slides = await JSZip.loadAsync((await convert("pptx")).buffer).then((zip) => zip.file("ppt/slides/slide1.xml").async("string"));
  assert.match(slides, /sz="2800"[\s\S]*?typeface="Consolas"/);
  const pdf = await PDFDocument.load((await convert("pdf")).buffer);
  const fonts = pdf.context.enumerateIndirectObjects().flatMap(([, o]) => (o.get?.(PDFName.of("BaseFont")) ? [String(o.get(PDFName.of("BaseFont")))] : []));
  assert.ok(fonts.includes("/Courier") && fonts.includes("/Helvetica"));

  const nothing = editsSchema.parse([{ section: 0, seen: 4, blocks: [{ type: "paragraph", runs: [] }] }]);
  await assert.rejects(convertFile(typeFor("md", "html"), MD, "a.md", { edits: nothing }), /nothing to convert/);
});

test("pictures become a PDF, one to a page, in the order given", async () => {
  const pagesOf = async ({ buffer }) => (await PDFDocument.load(buffer)).getPages();
  const plain = await convertFile("image-pdf", png(1600, 1200), "My photo.PNG");
  assert.equal(plain.filename, "My photo.pdf");
  assert.equal((await pagesOf(plain)).length, 1);

  const image = (id) => ({ type: "image", image: id, width: 100, align: "center", alt: "", caption: id === "source" ? "From the file" : "Sent along" });
  const blocks = [image("pic"), { type: "break" }, image("source")];
  const made = await convertFile("image-pdf", png(300, 900), "a.jpg", { edits: [{ section: 0, seen: 1, blocks }], images });
  assert.equal((await pagesOf(made)).length, 2);
  const { pages } = await new PDFParse({ data: new Uint8Array(made.buffer) }).getText();
  assert.match(pages[0].text, /Sent along/);
  assert.match(pages[1].text, /From the file/);
});

test("pictures are refused when they can't be read, and can't be made from a PDF", async () => {
  await assert.rejects(convertFile("image-pdf", Buffer.from("not a picture"), "a.png"), (err) => err.status === 422);
  await assert.rejects(convertFile("image-pdf", Buffer.from("%PDF-"), "a.pdf"), (err) => err.status === 400);
  const [section] = await previewFile("image-pdf", png(40, 20), "a.png");
  assert.equal(section.blocks[0].file.data.length, 0);
});
