import { extractPdfText, renderLinesToPdf, textToPdfBuffer } from "./pdf";
import { parseMarkdown, markdownBlocksToRenderLines, plainTextToMarkdown } from "./markdown";
import { escapeHtml, htmlToPlainText } from "./html";
import { extractDocxAsMarkdown, markdownToDocxBuffer } from "./word";
import { xlsxToPdfBuffer, pdfToXlsxBuffer } from "./excel";
import { pdfToPptxBuffer, pptxToPdfBuffer } from "./powerpoint";
import { type Section, assertHasContent, plainText } from "./document";
import { ConversionError } from "./errors";
import { readPdf } from "./pdfReader";
import { READERS } from "./readers";
import type { OutputStyle } from "./style";
import { WRITERS } from "./writers";
import { applyEdits } from "./applyEdits";
import type { SectionEdit } from "./edits";
import { epubToPdfBuffer, pdfToEpubBuffer } from "./epub";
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

export async function pdfToTxt(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const text = await extractPdfText(buffer);
  return toResult(Buffer.from(text, "utf-8"), filename, "txt");
}

export async function markdownToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const blocks = parseMarkdown(decodeText(buffer));
  const pdfBuffer = await renderLinesToPdf(markdownBlocksToRenderLines(blocks));
  return toResult(pdfBuffer, filename, "pdf");
}

export async function pdfToMarkdown(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const text = await extractPdfText(buffer);
  const markdown = plainTextToMarkdown(text);
  return toResult(Buffer.from(markdown, "utf-8"), filename, "md");
}

export async function htmlToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const text = htmlToPlainText(decodeText(buffer));
  const pdfBuffer = await textToPdfBuffer(text);
  return toResult(pdfBuffer, filename, "pdf");
}

export async function pdfToHtml(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const text = await extractPdfText(buffer);
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  const body = paragraphs
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br />")}</p>`)
    .join("\n");

  const html = `<!doctype html>\n<html>\n<head><meta charset="utf-8" /><title>Converted document</title></head>\n<body>\n${body}\n</body>\n</html>\n`;
  return toResult(Buffer.from(html, "utf-8"), filename, "html");
}

export async function docxToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const markdown = await extractDocxAsMarkdown(buffer);
  const blocks = parseMarkdown(markdown);
  const pdfBuffer = await renderLinesToPdf(markdownBlocksToRenderLines(blocks));
  return toResult(pdfBuffer, filename, "pdf");
}

export async function pdfToDocx(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const text = await extractPdfText(buffer);
  const markdown = plainTextToMarkdown(text);
  const docxBuffer = await markdownToDocxBuffer(markdown);
  return toResult(docxBuffer, filename, "docx");
}

export async function xlsxToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const pdfBuffer = await xlsxToPdfBuffer(buffer);
  return toResult(pdfBuffer, filename, "pdf");
}

export async function pdfToXlsx(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const xlsxBuffer = await pdfToXlsxBuffer(buffer);
  return toResult(xlsxBuffer, filename, "xlsx");
}

export async function pptxToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const pdfBuffer = await pptxToPdfBuffer(buffer);
  return toResult(pdfBuffer, filename, "pdf");
}

export async function pdfToPptx(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const pptxBuffer = await pdfToPptxBuffer(buffer);
  return toResult(pptxBuffer, filename, "pptx");
}

export async function epubToPdf(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const pdfBuffer = await epubToPdfBuffer(buffer);
  return toResult(pdfBuffer, filename, "pdf");
}

export async function pdfToEpub(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const epubBuffer = await pdfToEpubBuffer(buffer);
  return toResult(epubBuffer, filename, "epub");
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
    .reduce((n, b) => n + (b.type === "table" ? b.rows.length * b.rows[0]!.length : plainText(b.runs).split("\n").length), 0);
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
  if (sections.some((s) => s.blocks.some((b) => b.type === "heading"))) return sections;
  const text = sections.flatMap((s) => s.blocks).flatMap((b) => (b.type === "table" ? [] : b.runs));
  const bold = plainText(text.filter((run) => run.bold)).length;
  // Bold throughout is a choice of font, not a set of headings.
  if (bold > plainText(text).length * 0.4) return sections;
  let found = 0;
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

/** The same, with headings found where the file doesn't mark them. What the preview shows and its edits refer to. */
export async function readForEditing(buffer: Buffer, from: string, to: string): Promise<Section[]> {
  const sections = await readDocument(buffer, from, to);
  return from === "docx" || from === "html" ? findHeadings(sections) : sections;
}

/**
 * Any pair that doesn't involve PDF, and every pair when there is a style or
 * edits to apply. Other conversions to and from PDF use the converters above.
 */
export async function convertDocument(
  buffer: Buffer,
  filename: string,
  from: string,
  to: string,
  { style, edits }: { style?: OutputStyle; edits?: SectionEdit[] } = {}
): Promise<ConversionResult> {
  // Plain API conversions keep the file's own structure.
  let sections = await (style || edits ? readForEditing : readDocument)(buffer, from, to);
  if (edits?.length) {
    sections = applyEdits(sections, edits);
    if (!sections.some((s) => s.blocks.length > 0 || s.title)) {
      throw new ConversionError("Everything was removed, so there is nothing to convert.", 422);
    }
  }
  if (style?.firstRowHeader) sections = markHeaders(sections);
  assertFits(sections, to);
  const name = filename.replace(/\.[^.]+$/, "") || "Converted document";
  return toResult(await WRITERS[to]!(sections, name, style), filename, to as keyof typeof MIME_TYPES);
}
