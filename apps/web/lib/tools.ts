import { CONVERSION_PAIRS } from "@/lib/converters/catalog";

/**
 * One entry per conversion direction, for the public tool pages and the
 * directory. `kept` / `notKept` describe what lib/converters actually does:
 * the converters carry text and basic structure, not page layout. Update
 * them together with the converter.
 */
export interface Tool {
  slug: string;
  /** Registry key from lib/converters/registry.ts. */
  type: string;
  from: string;
  to: string;
  summary: string;
  kept: string[];
  notKept: string[];
}

export const FORMAT_NAMES: Record<string, string> = {
  pdf: "PDF",
  docx: "Word",
  xlsx: "Excel",
  pptx: "PowerPoint",
  epub: "EPUB",
  html: "HTML",
  md: "Markdown",
  txt: "Text",
};

const SCANS = "Scanned pages. They are pictures, so there is no text to read";
const LATIN_ONLY = "Characters outside Western European alphabets, which print as “?”";

const DETAILS: Record<string, Pick<Tool, "summary" | "kept" | "notKept">> = {
  "pdf-docx": {
    summary: "The text of the PDF as paragraphs you can edit.",
    kept: ["All selectable text, in reading order", "Paragraph breaks"],
    notKept: ["Images, columns, fonts and table layout", SCANS],
  },
  "pdf-xlsx": {
    summary: "Tables with ruled lines become rows and columns.",
    kept: [
      "Each table drawn with grid lines, on its own sheet",
      "If no table is found, each page’s text on its own sheet",
    ],
    notKept: ["Formulas, colors and number formats", SCANS],
  },
  "pdf-pptx": {
    summary: "One slide per page, with that page’s text on it.",
    kept: ["The text of every page", "Page order"],
    notKept: ["Images, backgrounds and text positions", SCANS],
  },
  "pdf-epub": {
    summary: "An e-book with one chapter per page.",
    kept: ["All selectable text", "A table of contents, one entry per page"],
    notKept: ["Images and the original cover", SCANS],
  },
  "pdf-html": {
    summary: "A plain web page containing the PDF’s text.",
    kept: ["All selectable text, in paragraphs", "Line breaks inside paragraphs"],
    notKept: ["Images, styles and links", SCANS],
  },
  "pdf-md": {
    summary: "The PDF’s text as plain Markdown paragraphs.",
    kept: ["All selectable text, in reading order", "Paragraph breaks"],
    notKept: ["Headings and lists, which arrive as ordinary text", "Images", SCANS],
  },
  "pdf-txt": {
    summary: "Every selectable word, with nothing around it.",
    kept: ["All selectable text, in reading order", "Line breaks"],
    notKept: ["Images and any formatting", SCANS],
  },
  "docx-pdf": {
    summary: "Headings, lists and paragraphs on US Letter pages.",
    kept: ["Heading levels, as larger bold text", "Bulleted and numbered lists", "Paragraphs"],
    notKept: ["Images, fonts, bold and italic", "Table layout. Cell text is kept", LATIN_ONLY],
  },
  "docx-md": {
    summary: "Clean Markdown with headings, lists and emphasis.",
    kept: ["Heading levels", "Bulleted and numbered lists", "Bold and italic"],
    notKept: ["Images, links and comments", "Table layout. Cell text is kept"],
  },
  "md-docx": {
    summary: "A Word file that uses real heading styles.",
    kept: ["Headings, as Word’s Heading 1 to 6", "Bulleted and numbered lists", "Paragraphs"],
    notKept: ["Bold and italic", "Images and tables, which stay as Markdown source"],
  },
  "md-pdf": {
    summary: "Your notes as US Letter pages with sized headings.",
    kept: ["Heading levels, as larger bold text", "Bulleted and numbered lists", "Paragraphs"],
    notKept: ["Bold and italic", "Images and tables, which stay as Markdown source", LATIN_ONLY],
  },
  "xlsx-pdf": {
    summary: "Each sheet starts a new page, one line per row.",
    kept: ["Every sheet, under its own name", "Cell values, including formula results"],
    notKept: ["Column alignment, colors and borders", "Charts and images", LATIN_ONLY],
  },
  "pptx-pdf": {
    summary: "One page per slide, with the slide’s text.",
    kept: ["The text of every slide", "Slide order and numbers"],
    notKept: ["Images, backgrounds and text positions", "Speaker notes", LATIN_ONLY],
  },
  "epub-pdf": {
    summary: "Every chapter in order, each starting a new page.",
    kept: ["Chapter titles and text", "Reading order"],
    notKept: ["Images, cover and fonts", "DRM-protected books cannot be opened", LATIN_ONLY],
  },
  "html-pdf": {
    summary: "The text of the page, without tags or scripts.",
    kept: ["Visible text, in document order", "Paragraph and line breaks"],
    notKept: ["Styles, images and links", LATIN_ONLY],
  },
  "txt-pdf": {
    summary: "Your text on US Letter pages, line for line.",
    kept: ["Every line, wrapped to the page width", "Blank lines"],
    notKept: [LATIN_ONLY],
  },
};

const slugName = (ext: string) => FORMAT_NAMES[ext]!.toLowerCase();

/** Fixed display order, most requested office formats first. */
const ORDER = Object.keys(DETAILS);

export const TOOLS: Tool[] = CONVERSION_PAIRS.flatMap(({ type, extensions: [a, b] }) =>
  [
    [a, b],
    [b, a],
  ].map(([from, to]) => ({
    slug: `${slugName(from!)}-to-${slugName(to!)}`,
    type,
    from: from!,
    to: to!,
    ...DETAILS[`${from}-${to}`]!,
  }))
).sort((x, y) => ORDER.indexOf(`${x.from}-${x.to}`) - ORDER.indexOf(`${y.from}-${y.to}`));

export function getTool(slug: string): Tool | undefined {
  return TOOLS.find((t) => t.slug === slug);
}

export function toolName(tool: Tool): string {
  return `${FORMAT_NAMES[tool.from]} to ${FORMAT_NAMES[tool.to]}`;
}
