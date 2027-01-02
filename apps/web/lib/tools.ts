import { getTargetsForExtension } from "@/lib/converters/catalog";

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
  jpg: "Image",
};

const SCANS = "Scanned pages. They are pictures, so there is no text to read";
const LATIN_ONLY = "Characters outside Western European alphabets, which print as “?”";

type Details = Pick<Tool, "summary" | "kept" | "notKept">;

/** Directions into and out of PDF, which each have a converter of their own. */
const PDF_DETAILS: Record<string, Details> = {
  "pdf-docx": {
    summary: "The PDF’s headings, paragraphs, lists and tables, ready to edit.",
    kept: ["All selectable text, in reading order", "Headings, lists and tables, worked out from how the page is laid out"],
    notKept: ["Images, fonts and the exact layout", SCANS],
  },
  "pdf-xlsx": {
    summary: "Tables become rows and columns, and other text gets a row per line.",
    kept: ["Each page on its own sheet", "Tables, numbered entries and “Name: value” lines in columns", "The rest of the text, in the rows around them"],
    notKept: ["Formulas, colors and number formats", SCANS],
  },
  "pdf-pptx": {
    summary: "Slides made from each page’s text and tables.",
    kept: ["The text and tables of every page", "Page order"],
    notKept: ["Images, backgrounds and text positions", SCANS],
  },
  "pdf-epub": {
    summary: "An e-book with chapters taken from the PDF’s headings, or its pages.",
    kept: ["All selectable text, with lists and tables", "A table of contents"],
    notKept: ["Images and the original cover", SCANS],
  },
  "pdf-html": {
    summary: "A plain web page with the PDF’s text and tables.",
    kept: ["All selectable text, in paragraphs", "Headings, lists and tables"],
    notKept: ["Images, styles and links", SCANS],
  },
  "pdf-md": {
    summary: "The PDF as Markdown, with its headings, lists and tables.",
    kept: ["All selectable text, in reading order", "Headings, lists and tables"],
    notKept: ["Images", SCANS],
  },
  "pdf-txt": {
    summary: "Every selectable word, with tables lined up in columns.",
    kept: ["All selectable text, in reading order", "Tables, lined up with spaces"],
    notKept: ["Images and any formatting", SCANS],
  },
  "docx-pdf": {
    summary: "Headings, lists and paragraphs on US Letter pages.",
    kept: ["Heading levels, as larger bold text", "Bulleted and numbered lists", "Paragraphs"],
    notKept: ["Images, fonts, bold and italic", "Table layout. Cell text is kept", LATIN_ONLY],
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
  "jpg-pdf": {
    summary: "JPG, PNG and other pictures in one PDF, each on its own page.",
    kept: ["Every picture, in the order you choose", "Shape and colors, without cropping", "Captions, headings and text you add in the preview"],
    notKept: [
      "Full size. Photos are made smaller, more so the more you add, to fit our 4 MB upload limit",
      "Text in the pictures. It can’t be selected or searched",
      "Movement in animated GIFs, and where a photo was taken",
    ],
  },
  "txt-pdf": {
    summary: "Your text on US Letter pages, line for line.",
    kept: ["Every line, wrapped to the page width", "Blank lines"],
    notKept: [LATIN_ONLY],
  },
};

/** Everything else shares one converter, so what carries over depends only on the two formats. */
const SUMMARIES: Record<string, string> = {
  "docx-xlsx": "Tables become cells, and the rest goes one line to a row.",
  "docx-pptx": "Each heading starts a slide, with its text and tables below.",
  "docx-epub": "An e-book with a chapter for each main heading.",
  "docx-html": "A clean web page with real headings, lists and tables.",
  "docx-md": "Clean Markdown with headings, lists, tables and links.",
  "docx-txt": "Just the words, with tables lined up in columns.",
  "xlsx-docx": "Each sheet as a Word table under its own heading.",
  "xlsx-pptx": "Each sheet as slides, with long tables split between them.",
  "xlsx-epub": "Each sheet as a chapter with its table inside.",
  "xlsx-html": "Each sheet as a table on one web page.",
  "xlsx-md": "Each sheet as a Markdown table under its name.",
  "xlsx-txt": "Each sheet as plain text, lined up in columns.",
  "pptx-docx": "Each slide’s title and text, starting on a new page.",
  "pptx-xlsx": "One sheet per slide, with tables in real cells.",
  "pptx-epub": "One chapter per slide, named after its title.",
  "pptx-html": "Every slide’s text on one long web page.",
  "pptx-md": "Slide titles as headings, with the text below.",
  "pptx-txt": "The words of every slide, in order.",
  "epub-docx": "The whole book, with each chapter on a new page.",
  "epub-xlsx": "One sheet per chapter, one line of text to a row.",
  "epub-pptx": "Each chapter as slides, split wherever a heading falls.",
  "epub-html": "The whole book as one web page.",
  "epub-md": "Chapters as headings, with lists, tables and links.",
  "epub-txt": "The whole book as plain text, in reading order.",
  "html-docx": "The page’s headings, lists and tables, ready to edit.",
  "html-xlsx": "The page’s tables in cells, and its text in rows.",
  "html-pptx": "Each heading starts a slide, with its text and tables below.",
  "html-epub": "An e-book with a chapter for each main heading.",
  "html-md": "Clean Markdown with headings, lists, tables and links.",
  "html-txt": "Just the words, without tags or scripts.",
  "md-docx": "A Word file with real heading styles, lists and tables.",
  "md-xlsx": "Tables become cells, and the rest goes one line to a row.",
  "md-pptx": "Each heading starts a slide, with its text and tables below.",
  "md-epub": "An e-book with a chapter for each main heading.",
  "md-html": "A web page with real headings, lists, tables and links.",
  "md-txt": "The words without the Markdown marks.",
  "txt-docx": "Your paragraphs in Word, with lined-up columns as tables.",
  "txt-xlsx": "One row per line, with lined-up columns in cells.",
  "txt-pptx": "Your paragraphs on as many slides as they need.",
  "txt-epub": "Your text as an e-book, in a single chapter.",
  "txt-html": "Your paragraphs as a web page.",
  "txt-md": "Your paragraphs, with lined-up columns as tables.",
};

/** What each source loses, wherever it goes. */
const LOST: Record<string, string[]> = {
  docx: ["Images, fonts and page layout", "Headers, footers and comments"],
  xlsx: ["Formulas. Their results are kept", "Colors, charts and number formats, such as currency signs"],
  pptx: ["Images, backgrounds and text positions", "Speaker notes"],
  epub: ["Images, cover and fonts", "DRM-protected books cannot be opened"],
  html: ["Images, styles and scripts", "Links to other pages of the same site. Their text is kept"],
  md: ["Images", "Links to other files. Their text is kept"],
  txt: ["Extra spaces inside a line, unless they line up columns"],
};
const STYLED = ["docx", "pptx", "epub", "html", "md"];

function sharedDetails(from: string, to: string): Details {
  const kept: string[] = [];
  const notKept = [...LOST[from]!];

  if (from === "xlsx") kept.push("Every sheet, under its own name", "Rows and columns, including formula results");
  else if (from === "pptx") kept.push("Every slide in order, under its title");
  else if (from === "epub") kept.push("Every chapter in reading order, under its title");
  else if (from === "txt") kept.push("Every paragraph and line");

  if (to === "xlsx") {
    kept.push(from === "txt" ? "Columns lined up with tabs or spaces, as cells" : "Tables, as cells", "Numbers you can add up");
    if (from !== "txt") kept.push("All other text, in reading order");
  } else if (from === "txt") kept.push("Columns lined up with tabs or spaces, as tables");
  else if (from !== "xlsx") {
    kept.push(to === "txt" ? "All text in reading order" : from === "pptx" ? "Tables" : "Headings, lists and tables");
    kept.push(to === "txt" ? "Tables, lined up in columns" : "Bold, italic and web links");
  }

  if (STYLED.includes(from) && !STYLED.includes(to)) notKept.push("Bold, italic and link addresses");
  else if (STYLED.includes(from)) notKept.push("Bold, italic and links inside table cells");
  if (to === "pptx") notKept.push("Files that would need more than 500 slides are turned down");
  return { summary: SUMMARIES[`${from}-${to}`]!, kept, notKept };
}

const slugName = (ext: string) => FORMAT_NAMES[ext]!.toLowerCase();

export const TOOLS: Tool[] = Object.keys(FORMAT_NAMES).flatMap((from) =>
  getTargetsForExtension(from).map(({ type, targetExt: to }) => ({
    slug: `${slugName(from)}-to-${slugName(to)}`,
    type,
    from,
    to,
    ...(PDF_DETAILS[`${from}-${to}`] ?? sharedDetails(from, to)),
  }))
);

export function getTool(slug: string): Tool | undefined {
  return TOOLS.find((t) => t.slug === slug);
}

export function toolName(tool: Tool): string {
  return `${FORMAT_NAMES[tool.from]} to ${FORMAT_NAMES[tool.to]}`;
}
