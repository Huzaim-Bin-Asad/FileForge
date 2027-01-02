export interface ConversionPair {
  /** Registry key from lib/converters/registry.ts. */
  type: string;
  extensions: [string, string];
  labels: Record<string, string>;
}

/** The older pairs, whose names in the API can't change. */
const NAMED_PAIRS: ConversionPair[] = [
  { type: "txt-pdf", extensions: ["txt", "pdf"], labels: { txt: "TXT", pdf: "PDF" } },
  { type: "pdf-markdown", extensions: ["pdf", "md"], labels: { pdf: "PDF", md: "Markdown" } },
  { type: "pdf-html", extensions: ["pdf", "html"], labels: { pdf: "PDF", html: "HTML" } },
  { type: "word-markdown", extensions: ["docx", "md"], labels: { docx: "Word", md: "Markdown" } },
  { type: "pdf-word", extensions: ["pdf", "docx"], labels: { pdf: "PDF", docx: "Word" } },
  { type: "pdf-excel", extensions: ["pdf", "xlsx"], labels: { pdf: "PDF", xlsx: "Excel" } },
  {
    type: "pdf-powerpoint",
    extensions: ["pdf", "pptx"],
    labels: { pdf: "PDF", pptx: "PowerPoint" },
  },
  { type: "epub-pdf", extensions: ["epub", "pdf"], labels: { epub: "EPUB", pdf: "PDF" } },
];

/** Every format, in the order they are listed, with its name in a pair's type. */
const FORMATS = [
  { ext: "pdf", name: "pdf", label: "PDF" },
  { ext: "docx", name: "word", label: "Word" },
  { ext: "xlsx", name: "excel", label: "Excel" },
  { ext: "pptx", name: "powerpoint", label: "PowerPoint" },
  { ext: "epub", name: "epub", label: "EPUB" },
  { ext: "html", name: "html", label: "HTML" },
  { ext: "md", name: "markdown", label: "Markdown" },
  { ext: "txt", name: "txt", label: "TXT" },
];

const isPair = (pair: ConversionPair, a: string, b: string) => pair.extensions.includes(a) && pair.extensions.includes(b);

/** Pictures, as JPEG or PNG. These only go one way, so "jpg" isn't among the formats to convert to. */
const IMAGE_PAIR: ConversionPair = { type: "image-pdf", extensions: ["jpg", "pdf"], labels: { jpg: "Image", pdf: "PDF" } };

/** Any document format to any other: the older pairs, then the rest. Pictures come last. */
export const CONVERSION_PAIRS: ConversionPair[] = [
  ...NAMED_PAIRS,
  ...FORMATS.flatMap((a, i) =>
    FORMATS.slice(i + 1)
      .filter((b) => !NAMED_PAIRS.some((pair) => isPair(pair, a.ext, b.ext)))
      .map((b): ConversionPair => ({
        type: `${a.name}-${b.name}`,
        extensions: [a.ext, b.ext],
        labels: { [a.ext]: a.label, [b.ext]: b.label },
      }))
  ),
  IMAGE_PAIR,
];

/** Accepted as inputs, but not pairs of their own. */
const EXTENSION_ALIASES: Record<string, string> = { htm: "html", jpeg: "jpg", png: "jpg" };

/** An extension and the others that mean the same, as files may have been recorded under any of them. */
export const spellingsOf = (ext: string): string[] => [ext, ...Object.keys(EXTENSION_ALIASES).filter((alias) => EXTENSION_ALIASES[alias] === ext)];

export interface ConversionTarget {
  type: string;
  targetExt: string;
  targetLabel: string;
}

export function normalizeExtension(ext: string): string {
  const lower = ext.toLowerCase();
  return EXTENSION_ALIASES[lower] ?? lower;
}

/** Given an uploaded file's extension, what can it be converted to? */
export function getTargetsForExtension(ext: string): ConversionTarget[] {
  const normalized = normalizeExtension(ext);
  return FORMATS.flatMap(({ ext: targetExt, label }) => {
    const pair = targetExt !== normalized && CONVERSION_PAIRS.find((p) => isPair(p, normalized, targetExt));
    return pair ? [{ type: pair.type, targetExt, targetLabel: label }] : [];
  });
}

/**
 * The output label for a recorded attempt. Pairs run both ways (a .md file
 * sent as "word-markdown" becomes Word), so the direction comes from the
 * uploaded filename; without a usable one, assume the pair's forward order.
 */
export function getTargetLabel(type: string, filename: string | null): string {
  const pair = CONVERSION_PAIRS.find((p) => p.type === type);
  if (!pair) return type;
  const sourceExt = normalizeExtension(filename?.match(/\.([^.]+)$/)?.[1] ?? "");
  const targetExt = pair.extensions[pair.extensions.indexOf(sourceExt) === 1 ? 0 : 1];
  return pair.labels[targetExt]!;
}

export const ACCEPTED_EXTENSIONS = Array.from(
  new Set(CONVERSION_PAIRS.flatMap((p) => p.extensions).concat(Object.keys(EXTENSION_ALIASES)))
).sort();
