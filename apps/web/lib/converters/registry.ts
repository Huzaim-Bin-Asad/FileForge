import { CONVERSION_PAIRS, normalizeExtension } from "./catalog";
import { ConversionError } from "./errors";
import { toPreview, type PreviewSection, type SectionEdit } from "./edits";
import type { ImageFile } from "./document";
import type { ReadyExtras } from "./extras";
import { fitStyle, isStyledFormat, type OutputStyle } from "./style";
import type { ConversionResult, ConvertedFile } from "./types";
import {
  txtToPdf,
  markdownToPdf,
  htmlToPdf,
  docxToPdf,
  xlsxToPdf,
  pptxToPdf,
  epubToPdf,
  convertDocument,
  readForEditing,
} from "./converters";

export { ConversionError };

type Handler = (buffer: Buffer, filename: string) => Promise<ConversionResult>;

interface ConversionDefinition {
  supported: boolean;
  handlers: Record<string, Handler>;
}

/** PDFs are read through the shared document model, so their tables and headings are kept. */
const fromPdf =
  (to: string): Handler =>
  (buffer, filename) =>
    convertDocument(buffer, filename, "pdf", to);

const CONVERSION_REGISTRY: Record<string, ConversionDefinition> = {
  "txt-pdf": {
    supported: true,
    handlers: { txt: txtToPdf, pdf: fromPdf("txt") },
  },
  "pdf-markdown": {
    supported: true,
    handlers: { pdf: fromPdf("md"), md: markdownToPdf },
  },
  "pdf-html": {
    supported: true,
    handlers: { pdf: fromPdf("html"), html: htmlToPdf },
  },
  "pdf-word": {
    supported: true,
    handlers: { pdf: fromPdf("docx"), docx: docxToPdf },
  },
  "pdf-excel": {
    supported: true,
    handlers: { pdf: fromPdf("xlsx"), xlsx: xlsxToPdf },
  },
  "pdf-powerpoint": {
    supported: true,
    handlers: { pdf: fromPdf("pptx"), pptx: pptxToPdf },
  },
  "epub-pdf": {
    supported: true,
    handlers: { epub: epubToPdf, pdf: fromPdf("epub") },
  },
  "image-pdf": {
    supported: true,
    handlers: { jpg: (buffer, filename) => convertDocument(buffer, filename, "jpg", "pdf") },
  },
};

// Every pair without PDF goes through the shared document model (document.ts).
for (const { type, extensions } of CONVERSION_PAIRS) {
  const [a, b] = extensions;
  CONVERSION_REGISTRY[type] ??= {
    supported: true,
    handlers: {
      [a]: (buffer, filename) => convertDocument(buffer, filename, a, b),
      [b]: (buffer, filename) => convertDocument(buffer, filename, b, a),
    },
  };
}

function getExtension(filename: string): string {
  const match = filename.match(/\.([^.]+)$/);
  return match ? match[1]!.toLowerCase() : "";
}

/**
 * Resolves `(conversionType, filename)` to a handler without running it —
 * the exact same checks `convertFile` makes before it calls the handler,
 * pulled out so a caller can validate a request up front (e.g. before
 * enqueueing an async job) and get the identical ConversionError a rejected
 * synchronous conversion would have thrown.
 */
export function resolveConversionHandler(
  conversionType: string,
  filename: string
): { handler: Handler; sourceFormat: string } {
  const definition = CONVERSION_REGISTRY[conversionType];

  if (!definition) {
    throw new ConversionError(`Unknown conversion type: "${conversionType}".`, 400);
  }

  if (!definition.supported) {
    throw new ConversionError(
      "This conversion isn't implemented yet — check back soon.",
      501
    );
  }

  const sourceFormat = getExtension(filename);
  const handler = definition.handlers[normalizeExtension(sourceFormat)];

  if (!handler) {
    const expected = Object.keys(definition.handlers)
      .map((ext) => `.${ext}`)
      .join(" or ");
    throw new ConversionError(
      `That file doesn't match this conversion. Expected ${expected}.`,
      400
    );
  }

  return { handler, sourceFormat };
}

/** For a pair already known to fit the file. */
function direction(conversionType: string, sourceFormat: string) {
  const from = normalizeExtension(sourceFormat);
  const to = CONVERSION_PAIRS.find((pair) => pair.type === conversionType)!.extensions.find((ext) => ext !== from)!;
  return { from, to };
}

/** What the file turns into, such as "pdf". Throws when the pair doesn't fit the file. */
export const targetFormat = (conversionType: string, filename: string) => direction(conversionType, resolveConversionHandler(conversionType, filename).sourceFormat).to;

/** What `convertFile` would put in the file, for showing and editing first. */
export async function previewFile(conversionType: string, buffer: Buffer, filename: string): Promise<PreviewSection[]> {
  const { sourceFormat } = resolveConversionHandler(conversionType, filename);
  const { from, to } = direction(conversionType, sourceFormat);
  return toPreview(await readForEditing(buffer, from, to));
}

export async function convertFile(
  conversionType: string,
  buffer: Buffer,
  filename: string,
  {
    style,
    edits,
    images,
    extras,
  }: {
    /** Ignored for text and Markdown, which have no styling. */
    style?: OutputStyle | null;
    /** Changes made in the preview. An empty list still means "as previewed". */
    edits?: SectionEdit[] | null;
    /** Pictures the edits put in, by id. */
    images?: ReadonlyMap<string, ImageFile>;
    extras?: ReadyExtras | null;
  } = {}
): Promise<ConvertedFile> {
  const { handler, sourceFormat } = resolveConversionHandler(conversionType, filename);
  const { from, to } = direction(conversionType, sourceFormat);
  const look = style && isStyledFormat(to) ? fitStyle(style, to) : undefined;
  const result =
    look || edits || extras
      ? await convertDocument(buffer, filename, from, to, { style: look, edits: edits ?? (extras ? [] : undefined), images, extras: extras ?? undefined })
      : await handler(buffer, filename);

  return {
    ...result,
    sourceFormat,
    targetFormat: getExtension(result.filename),
  };
}
