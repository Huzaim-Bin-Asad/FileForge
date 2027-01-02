import ExcelJS from "exceljs";
import JSZip from "jszip";
import mammoth from "mammoth";
import { type Block, type Run, type Section, plainText, pushTable, safeHref, tidyRuns } from "./document";
import { layoutUnwrapper } from "./docxTables";
import { readEpubChapters } from "./epub";
import { pictureWidth } from "./edits";
import { ConversionError } from "./errors";
import { readImageFile } from "./imageFile";
import { markdownToBlocks } from "./markdownReader";
import { attribute, decodeEntities, htmlToBlocks, tokenize } from "./markup";

/** Windows editors often start a file with a byte-order mark, which would hide a leading "# ". */
const decode = (buffer: Buffer) => buffer.toString("utf-8").replace(/^\uFEFF/, "");

async function readDocx(buffer: Buffer): Promise<Section[]> {
  // Pictures aren't carried over, so don't spend memory encoding them.
  const convertImage = mammoth.images.imgElement(async () => ({ src: "" }));
  // mammoth's types leave this option out.
  const options = { convertImage, styleMap: ["p[style-name='Title'] => h1:fresh"], transformDocument: await layoutUnwrapper(buffer) };
  const { value } = await mammoth.convertToHtml({ buffer }, options);
  return [{ blocks: htmlToBlocks(value, { keepTables: true }) }];
}

function cellText(cell: ExcelJS.Cell): string {
  // Every cell of a merged area repeats the first one's value.
  if (cell.isMerged && cell.master !== cell) return "";
  const { value } = cell;
  const result = value && typeof value === "object" && "result" in value ? value.result : value;
  if (result instanceof Date) {
    if (Number.isNaN(result.getTime())) return "";
    const [day, time] = result.toISOString().split("T");
    return time!.startsWith("00:00:00") ? day! : `${day} ${time!.slice(0, 5)}`;
  }
  if (result && typeof result === "object" && "error" in result) return String(result.error);
  if (result === null || result === undefined) return "";
  return typeof result === "object" ? cell.text : String(result);
}

async function readXlsx(buffer: Buffer): Promise<Section[]> {
  const workbook = new ExcelJS.Workbook();
  // exceljs's bundled types declare their own Buffer that doesn't match Node's.
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  return workbook.worksheets.map((sheet) => {
    const cells: Map<number, string>[] = [];
    const used = new Set<number>();
    sheet.eachRow((row) => {
      const found = new Map<number, string>();
      row.eachCell((cell, column) => {
        const text = cellText(cell);
        if (!text.trim()) return;
        found.set(column, text);
        used.add(column);
      });
      if (found.size) cells.push(found);
    });
    // Only columns with something in them, so a stray cell far to the right doesn't add thousands.
    const columns = [...used].sort((a, b) => a - b);
    if (cells.length * columns.length > 2_000_000) {
      throw new ConversionError("A sheet in this workbook is too large to convert.", 422);
    }
    const blocks: Block[] = [];
    pushTable(blocks, cells.map((row) => columns.map((c) => row.get(c) ?? "")));
    return { title: sheet.name, blocks };
  }).filter((section) => section.blocks.length > 0);
}

/** Slide paths in the order they are shown, which is not always the order they are numbered. */
async function slidePaths(zip: JSZip): Promise<string[]> {
  const [presentation, rels] = await Promise.all(
    ["ppt/presentation.xml", "ppt/_rels/presentation.xml.rels"].map((path) => zip.file(path)?.async("string"))
  );
  const targets = relationships(rels);
  return [...(presentation ?? "").matchAll(/<p:sldId\b([^>]*)>/g)]
    .map((m) => targets.get(attribute(m[1]!, "r:id") ?? ""))
    .filter((target) => target !== undefined)
    .map((target) => (target.startsWith("/") ? target.slice(1) : `ppt/${target}`))
    .filter((path) => zip.file(path));
}

function relationships(rels: string | undefined): Map<string, string> {
  const found = new Map<string, string>();
  for (const m of (rels ?? "").matchAll(/<Relationship\b([^>]*)>/g)) {
    const id = attribute(m[1]!, "id");
    const target = attribute(m[1]!, "target");
    if (id && target) found.set(id, target);
  }
  return found;
}

function readSlide(xml: string, links: Map<string, string>): Section {
  const blocks: Block[] = [];
  let title: string | undefined;
  let placeholder = "";
  let runs: Run[] = [];
  let style: Omit<Run, "text"> = {};
  let inText = false;
  let item: { ordered: boolean; depth: number } | null = null;
  let depth = 0;
  let index = 0;
  let rows: string[][] | null = null;

  for (const token of tokenize(xml, new Set(["mc:fallback"]))) {
    if (token.kind === "text") {
      if (inText) runs.push({ ...style, text: token.text });
      continue;
    }
    const opening = token.kind === "open";
    const starts = opening && !token.selfClosing;
    switch (token.name) {
      case "p:sp":
        placeholder = "";
        break;
      case "p:ph":
        if (opening) placeholder = attribute(token.attrs, "type") ?? "body";
        break;
      case "a:tbl":
        if (starts) rows = [];
        else if (rows) {
          pushTable(blocks, rows);
          rows = null;
        }
        break;
      case "a:tr":
        if (starts) rows?.push([]);
        break;
      case "a:tc":
        if (opening) rows?.at(-1)?.push("");
        break;
      case "a:t":
        inText = starts;
        break;
      case "a:br":
        if (opening) runs.push({ text: "\n" });
        break;
      case "a:r":
        style = {};
        break;
      case "a:rpr":
        if (!opening) break;
        style = {
          bold: /^(1|true)$/.test(attribute(token.attrs, "b") ?? "") || undefined,
          italic: /^(1|true)$/.test(attribute(token.attrs, "i") ?? "") || undefined,
        };
        break;
      case "a:hlinkclick":
        if (opening) style.href = safeHref(links.get(attribute(token.attrs, "r:id") ?? ""));
        break;
      case "a:ppr":
        if (opening) depth = Math.min(Number(attribute(token.attrs, "lvl")) || 0, 8);
        break;
      case "a:buchar":
      case "a:buautonum":
        if (opening) item = { ordered: token.name === "a:buautonum", depth };
        break;
      case "a:p": {
        if (starts) {
          runs = [];
          item = null;
          depth = 0;
          break;
        }
        const tidy = tidyRuns(runs);
        runs = [];
        const row = rows?.at(-1);
        if (row) {
          if (row.length) row[row.length - 1] += `${plainText(tidy)}\n`;
          break;
        }
        // Slide numbers, dates and footers repeat on every slide.
        if (tidy.length === 0 || /^(sldNum|dt|ftr)$/.test(placeholder)) break;
        if (/title$/i.test(placeholder)) title = title ? `${title} ${plainText(tidy)}` : plainText(tidy);
        else if (item) {
          index = item.ordered ? index + 1 : 0;
          blocks.push({ type: "item", ordered: item.ordered, depth: item.depth, index, runs: tidy });
        } else blocks.push({ type: "paragraph", runs: tidy });
        if (!item?.ordered) index = 0;
        break;
      }
    }
  }
  return { title, blocks };
}

async function readPptx(buffer: Buffer): Promise<Section[]> {
  const zip = await JSZip.loadAsync(buffer);
  const paths = await slidePaths(zip);
  const slides = await Promise.all(
    paths.map(async (path) => {
      const rels = await zip.file(path.replace(/([^/]+)$/, "_rels/$1.rels"))?.async("string");
      return readSlide(await zip.file(path)!.async("string"), relationships(rels));
    })
  );
  if (slides.every((slide) => !slide.title && slide.blocks.length === 0)) return [];
  return slides.map((slide, i) => ({ ...slide, title: slide.title?.replace(/\s+/g, " ") ?? `Slide ${i + 1}` }));
}

async function readEpub(buffer: Buffer): Promise<Section[]> {
  const chapters = (await readEpubChapters(buffer)).map((html) => {
    const blocks = htmlToBlocks(html);
    const first = blocks[0];
    const title = decodeEntities(html.match(/<title[^>]*>([^<]*)/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
    if (first?.type !== "heading") return { title, blocks, own: false };
    return { title: plainText(first.runs).replace(/\s+/g, " "), blocks: blocks.slice(1), own: true };
  });
  // Many books give every chapter file the book's own title, which names none of them.
  const uses = new Map<string, number>();
  for (const { title } of chapters) uses.set(title, (uses.get(title) ?? 0) + 1);
  return chapters
    .filter((c) => c.blocks.length > 0 || c.own)
    .map(({ title, blocks, own }, i) => ({ blocks, title: own || (title && uses.get(title) === 1) ? title : `Chapter ${i + 1}` }));
}

/** Whether lines split at their gaps make a table, and not labels, a letter's heading or stray spaces. */
function isTextTable(lines: string[], rows: string[][]): boolean {
  const width = rows[0]!.length;
  if (rows.length < 2 || width < 2) return false;
  if (width === 2 && rows.filter((row) => row[0]!.trim().endsWith(":")).length > rows.length / 2) return false;
  if (lines.every((line) => line.trim().includes("\t"))) return true;
  if (width === 2 && rows.length < 3) return false;
  if (rows.some((row) => row.length !== width)) return false;
  // Columns made with spaces start, or end, in the same place on every line.
  const edges = lines.map((line, r) => {
    let at = 0;
    return rows[r]!.map((cell) => {
      const start = line.indexOf(cell, at);
      at = start + cell.length;
      return [start, at] as const;
    });
  });
  return rows[0]!.every((_, c) => c === 0 || [0, 1].some((side) => edges.every((row) => Math.abs(row[c]![side]! - edges[0]![c]![side]!) <= 1)));
}

/** Blank lines separate paragraphs. Lines whose columns line up are a table. */
function readTxt(buffer: Buffer): Section[] {
  const blocks: Block[] = [];
  for (const chunk of decode(buffer).replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const lines = chunk.split("\n").filter((line) => line.trim());
    if (lines.length === 0) continue;
    // Two spaces after a full stop is a typing habit, not a column.
    const rows = lines.map((line) => line.trim().split(line.includes("\t") ? /\t/ : /(?<![.!?:]) {2,}/));
    if (isTextTable(lines, rows)) {
      pushTable(blocks, rows);
    } else {
      const runs = tidyRuns([{ text: lines.join("\n") }]);
      if (runs.length) blocks.push({ type: "paragraph", runs });
    }
  }
  return [{ blocks }];
}

function readPicture(buffer: Buffer): Section[] {
  const file = readImageFile(buffer);
  if (!file) throw new ConversionError("We couldn’t read this picture. Use a PNG or JPEG of up to 30 megapixels.", 422);
  return [{ blocks: [{ type: "image", file, width: pictureWidth(file.width, file.height), align: "center", alt: "", caption: "" }] }];
}

export const READERS: Record<string, (buffer: Buffer) => Section[] | Promise<Section[]>> = {
  docx: readDocx,
  xlsx: readXlsx,
  pptx: readPptx,
  epub: readEpub,
  html: (buffer) => [{ blocks: htmlToBlocks(decode(buffer)) }],
  md: (buffer) => [{ blocks: markdownToBlocks(decode(buffer)) }],
  txt: readTxt,
  jpg: readPicture,
};
