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
 * Any pair that doesn't involve PDF, and every pair when there is a style to
 * apply. Plain conversions to and from PDF use the converters above.
 */
export async function convertDocument(
  buffer: Buffer,
  filename: string,
  from: string,
  to: string,
  style?: OutputStyle
): Promise<ConversionResult> {
  let sections;
  try {
    sections = await (from === "pdf" ? readPdf(buffer, to) : READERS[from]!(buffer));
    if (style?.firstRowHeader) sections = markHeaders(sections);
  } catch (err) {
    if (err instanceof ConversionError) throw err;
    console.error(`Reading a .${from} file failed`, err);
    throw new ConversionError(
      `This file couldn’t be opened. It may be damaged, password-protected, or not really a .${from} file.`,
      422
    );
  }
  assertHasContent(sections);
  assertFits(sections, to);
  const name = filename.replace(/\.[^.]+$/, "") || "Converted document";
  return toResult(await WRITERS[to]!(sections, name, style), filename, to as keyof typeof MIME_TYPES);
}
