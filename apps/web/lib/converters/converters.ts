import { extractPdfText, renderLinesToPdf, textToPdfBuffer } from "./pdf";
import { parseMarkdown, markdownBlocksToRenderLines, plainTextToMarkdown } from "./markdown";
import { escapeHtml, htmlToPlainText } from "./html";         
import { extractDocxAsMarkdown, markdownToDocxBuffer } from "./word";
import { xlsxToPdfBuffer, pdfToXlsxBuffer } from "./excel";
import { pdfToPptxBuffer, pptxToPdfBuffer } from "./powerpoint";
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

export async function docxToMarkdown(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const markdown = await extractDocxAsMarkdown(buffer);
  return toResult(Buffer.from(markdown, "utf-8"), filename, "md");
}

export async function markdownToDocx(buffer: Buffer, filename: string): Promise<ConversionResult> {
  const docxBuffer = await markdownToDocxBuffer(decodeText(buffer));
  return toResult(docxBuffer, filename, "docx");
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
