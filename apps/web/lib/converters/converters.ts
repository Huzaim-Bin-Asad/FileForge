import { renderLinesToPdf, textToPdfBuffer } from "./pdf";
import { parseMarkdown, markdownBlocksToRenderLines } from "./markdown";
import { htmlToPlainText } from "./html";
import { extractDocxAsMarkdown } from "./word";
import { xlsxToPdfBuffer } from "./excel";
import { pptxToPdfBuffer } from "./powerpoint";
import { type ImageFile, type Section, assertHasContent, plainText, runsOf } from "./document";
import { ConversionError } from "./errors";
import { readPdf } from "./pdfReader";
import { READERS } from "./readers";
import { toSheetRows } from "./sheetRows";
import type { OutputStyle } from "./style";
import { WRITERS } from "./writers";
import { applyEdits, isBlank } from "./applyEdits";
import { SOURCE_IMAGE, type SectionEdit } from "./edits";
import type { ReadyExtras } from "./extras";
import { epubToPdfBuffer } from "./epub";
import type { ConversionResult } from "./types";

function withExtension(filename: string, extension: string): string {
  const base = filename.includes(".")
    ? filename.slice(0, filename.lastIndexOf("."))
    : filename;
  return `${base}.${extension}`;
}

const MIME_TYPES = {
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  html: "text/html",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  epub: "application/epub+zip",
} as const;

function toResult(
  buffer: Buffer,
  filename: string,
  extension: keyof typeof MIME_TYPES
): ConversionResult {
  return {
    buffer,
    filename: withExtension(filename, extension),
    mimeType: MIME_TYPES[extension],
  };
}

/** Windows editors often start a file with a byte-order mark, which would hide a leading "# ". */
function decodeText(buffer: Buffer): string {
  return buffer.toString("utf-8").replace(/^\uFEFF/, "");
}

export async function txtToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const pdfBuffer = await textToPdfBuffer(decodeText(buffer));
  return toResult(pdfBuffer, filename, "pdf");
}

export async function markdownToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const blocks = parseMarkdown(decodeText(buffer));
  const pdfBuffer = await renderLinesToPdf(markdownBlocksToRenderLines(blocks));
  return toResult(pdfBuffer, filename, "pdf");
}

export async function htmlToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const text = htmlToPlainText(decodeText(buffer));
  const pdfBuffer = await textToPdfBuffer(text);
  return toResult(pdfBuffer, filename, "pdf");
}

export async function docxToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const markdown = await extractDocxAsMarkdown(buffer);
  const blocks = parseMarkdown(markdown);
  const pdfBuffer = await renderLinesToPdf(markdownBlocksToRenderLines(blocks));
  return toResult(pdfBuffer, filename, "pdf");
}

export async function xlsxToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const pdfBuffer = await xlsxToPdfBuffer(buffer);
  return toResult(pdfBuffer, filename, "pdf");
}

export async function pptxToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const pdfBuffer = await pptxToPdfBuffer(buffer);
  return toResult(pdfBuffer, filename, "pdf");
}

export async function epubToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const pdfBuffer = await epubToPdfBuffer(buffer);
  return toResult(pdfBuffer, filename, "pdf");
}

/**
 * The most table cells and lines of text to write into one file. Office files
 * take far more memory to build than to read, and running out would take down
 * other people's conversions too.
 */
const MAX_PARTS: Partial<Record<string, number>> = { docx: 50_000, xlsx: 250_000, pptx: 50_000, pdf: 250_000 };
const PART_NAMES: Partial<Record<string, string>> = { docx: "Word", xlsx: "Excel", pptx: "PowerPoint", pdf: "PDF" };

function assertFits(sections: Section[], to: string): void {
  const parts = sections
    .flatMap((s) => s.blocks)
    .reduce((n, b) => n + (b.type === "table" ? b.rows.length * b.rows[0]!.length : plainText(runsOf(b)).split("\n").length), 0);
  if (parts <= (MAX_PARTS[to] ?? Infinity)) return;
  throw new ConversionError(`This file is too long to convert to ${PART_NAMES[to]}. Split it into smaller files first.`, 422);
}

/** Most files don't mark their header row, so a style can say to treat the first one as it. */
function markHeaders(sections: Section[]): Section[] {
  return sections.map((section) => ({
    ...section,
    blocks: section.blocks.map((b) => (b.type === "table" && !b.header && b.rows.length > 1 ? { ...b, header: true } : b)),
  }));
}

/**
 * Many people make headings by setting a line in bold. When a document has no
 * real ones, its short bold lines are taken as headings, the first as the title.
 */
function findHeadings(sections: Section[]): Section[] {
  const first = sections.find((s) => s.blocks.length)?.blocks[0];
  // A title alone doesn't mean the rest are marked.
  const title = first?.type === "heading" ? first : null;
  if (sections.some((s) => s.blocks.some((b) => b.type === "heading" && b !== title))) return sections;
  const text = sections.flatMap((s) => s.blocks).flatMap(runsOf);
  const bold = plainText(text.filter((run) => run.bold)).length;
  // Bold throughout is a choice of font, not a set of headings.
  if (bold > plainText(text).length * 0.4) return sections;
  let found = title ? 1 : 0;
  return sections.map((section) => ({
    ...section,
    blocks: section.blocks.map((b, i) => {
      if (b.type !== "paragraph" || b.pre || !section.blocks[i + 1]) return b;
      const line = plainText(b.runs);
      if (line.length > 80 || /\n|[.,;:]$/.test(line) || !/\p{L}/u.test(line) || !b.runs.every((run) => run.bold || !run.text.trim())) return b;
      return { type: "heading" as const, level: found++ === 0 ? 1 : 2, runs: [{ text: line }] };
    }),
  }));
}

/** A file as the document it holds. `to` matters for PDFs, which are divided to suit the output. */
async function readDocument(buffer: Buffer, from: string, to: string): Promise<Section[]> {
  let sections;
  try {
    sections = await (from === "pdf" ? readPdf(buffer, to) : READERS[from]!(buffer));
  } catch (err) {
    if (err instanceof ConversionError) throw err;
    console.error(`Reading a .${from} file failed`, err);
    throw new ConversionError(
      `This file couldn’t be opened. It may be damaged, password-protected, or not really a .${from} file.`,
      422
    );
  }
  assertHasContent(sections);
  return sections;
}

/** Text going into a spreadsheet is put in rows and columns. A workbook already has its own. */
const arrange = (sections: Section[], from: string, to: string) => (to === "xlsx" && from !== "xlsx" ? toSheetRows(sections) : sections);

/** The same, with headings found where the file doesn't mark them. What the preview shows and its edits refer to. */
export async function readForEditing(buffer: Buffer, from: string, to: string): Promise<Section[]> {
  const sections = await readDocument(buffer, from, to);
  return arrange(from === "docx" || from === "html" ? findHeadings(sections) : sections, from, to);
}

/**
 * Every pair, except that plain conversions to PDF use the converters above.
 */
export async function convertDocument(
  buffer: Buffer,
  filename: string,
  from: string,
  to: string,
  { style, edits, images, extras }: { style?: OutputStyle; edits?: SectionEdit[]; images?: ReadonlyMap<string, ImageFile>; extras?: ReadyExtras } = {}
): Promise<ConversionResult> {
  // Plain API conversions keep the file's own structure.
  let sections = style || edits ? await readForEditing(buffer, from, to) : arrange(await readDocument(buffer, from, to), from, to);
  if (edits?.length) {
    const source = from === "jpg" ? sections[0]!.blocks[0] : undefined;
    sections = applyEdits(sections, edits, source?.type === "image" ? new Map(images).set(SOURCE_IMAGE, source.file) : images);
    if (!sections.some((s) => s.title || s.blocks.some((b) => !isBlank(b)))) {
      throw new ConversionError("Everything was removed, so there is nothing to convert.", 422);
    }
  }
  if (style?.firstRowHeader) sections = markHeaders(sections);
  assertFits(sections, to);
  const name = filename.replace(/\.[^.]+$/, "") || "Converted document";
  return toResult(await WRITERS[to]!(sections, name, style, extras), filename, to as keyof typeof MIME_TYPES);
}
