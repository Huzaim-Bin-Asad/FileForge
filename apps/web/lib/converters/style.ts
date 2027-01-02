/**
 * How a converted file looks. One shape covers every format; STYLE_FIELDS says
 * which parts of it a format can show. Safe to import in the browser.
 *
 * A conversion without a style is "plain" and comes out exactly as it did
 * before styles existed.
 */
export const FONTS = {
  // What new Word, PowerPoint and Excel files start with.
  aptos: { label: "Aptos", family: "Aptos", css: "Aptos, Calibri, 'Segoe UI', Arial, sans-serif" },
  aptosDisplay: { label: "Aptos Display", family: "Aptos Display", css: "'Aptos Display', Aptos, Calibri, 'Segoe UI', Arial, sans-serif" },
  aptosNarrow: { label: "Aptos Narrow", family: "Aptos Narrow", css: "'Aptos Narrow', 'Arial Narrow', Calibri, Arial, sans-serif" },
  arial: { label: "Arial", family: "Arial", css: "Arial, Helvetica, sans-serif" },
  calibri: { label: "Calibri", family: "Calibri", css: "Calibri, Carlito, sans-serif" },
  cambria: { label: "Cambria", family: "Cambria", css: "Cambria, Caladea, Georgia, serif" },
  centuryGothic: { label: "Century Gothic", family: "Century Gothic", css: "'Century Gothic', Questrial, Futura, sans-serif" },
  comicSans: { label: "Comic Sans MS", family: "Comic Sans MS", css: "'Comic Sans MS', 'Comic Sans', cursive" },
  consolas: { label: "Consolas", family: "Consolas", css: "Consolas, Inconsolata, Menlo, monospace" },
  courier: { label: "Courier New", family: "Courier New", css: "'Courier New', Courier, monospace" },
  garamond: { label: "Garamond", family: "Garamond", css: "Garamond, 'EB Garamond', Georgia, serif" },
  georgia: { label: "Georgia", family: "Georgia", css: "Georgia, serif" },
  impact: { label: "Impact", family: "Impact", css: "Impact, 'Arial Narrow Bold', sans-serif" },
  segoe: { label: "Segoe UI", family: "Segoe UI", css: "'Segoe UI', 'Open Sans', sans-serif" },
  tahoma: { label: "Tahoma", family: "Tahoma", css: "Tahoma, Verdana, sans-serif" },
  times: { label: "Times New Roman", family: "Times New Roman", css: "'Times New Roman', Times, serif" },
  trebuchet: { label: "Trebuchet MS", family: "Trebuchet MS", css: "'Trebuchet MS', sans-serif" },
  verdana: { label: "Verdana", family: "Verdana", css: "Verdana, Geneva, sans-serif" },
} as const;
export type FontKey = keyof typeof FONTS;
export const FONT_KEYS = Object.keys(FONTS) as FontKey[];

export const BORDERS = ["all", "rows", "none"] as const;
export const SPACINGS = ["tight", "normal", "relaxed"] as const;
export const PAGE_SIZES = ["a4", "letter"] as const;
export const MARGINS = ["narrow", "normal", "wide"] as const;
export const WIDTHS = ["narrow", "medium", "full"] as const;
export const MIN_FONT_SIZE = 8;
export const MAX_FONT_SIZE = 18;

export interface OutputStyle {
  font: FontKey;
  /** Body text, in points. Headings are sized from it. */
  fontSize: number;
  /** Colors are always "#rrggbb". */
  textColor: string;
  headingColor: string;
  background: string;
  headerFill: string;
  headerText: string;
  banded: boolean;
  bandFill: string;
  borders: (typeof BORDERS)[number];
  borderColor: string;
  /** Many files don't say which row holds the column names, so this assumes the first. */
  firstRowHeader: boolean;
  freezeHeader: boolean;
  filters: boolean;
  spacing: (typeof SPACINGS)[number];
  pageSize: (typeof PAGE_SIZES)[number];
  margins: (typeof MARGINS)[number];
  pageNumbers: boolean;
  width: (typeof WIDTHS)[number];
}
export type StyleField = keyof OutputStyle;

export const STYLED_FORMATS = ["xlsx", "docx", "pdf", "pptx", "html", "epub"] as const;
export type StyledFormat = (typeof STYLED_FORMATS)[number];
export const isStyledFormat = (ext: string | undefined): ext is StyledFormat =>
  (STYLED_FORMATS as readonly string[]).includes(ext ?? "");

const TABLE: StyleField[] = ["headerFill", "headerText", "banded", "bandFill", "borders", "borderColor", "firstRowHeader"];
export const STYLE_FIELDS: Record<StyledFormat, ReadonlySet<StyleField>> = {
  xlsx: new Set<StyleField>(["font", "fontSize", "textColor", "headingColor", ...TABLE, "freezeHeader", "filters"]),
  docx: new Set<StyleField>(["font", "fontSize", "textColor", "headingColor", ...TABLE, "spacing", "pageSize", "margins"]),
  pdf: new Set<StyleField>(["font", "fontSize", "textColor", "headingColor", ...TABLE, "spacing", "pageSize", "margins", "pageNumbers"]),
  pptx: new Set<StyleField>(["font", "textColor", "headingColor", "background", ...TABLE]),
  html: new Set<StyleField>(["font", "fontSize", "textColor", "headingColor", "background", ...TABLE, "spacing", "width"]),
  // Reading apps choose the page color and text size themselves.
  epub: new Set<StyleField>(["font", "textColor", "headingColor", ...TABLE, "spacing"]),
};

/** PDF carries its fonts with it, and these three are the ones built into every reader. */
export const PDF_FONTS: FontKey[] = ["arial", "times", "courier"];
export const fontsFor = (format: StyledFormat) => (format === "pdf" ? PDF_FONTS : FONT_KEYS);
/** PDF readers call their own copy of Arial by another name. */
export const fontLabel = (font: FontKey, format: string) => (format === "pdf" && font === "arial" ? "Helvetica" : FONTS[font].label);
const SERIFS: FontKey[] = ["times", "georgia", "cambria", "garamond"];
export const toPdfFont = (font: FontKey): "arial" | "times" | "courier" => (font === "courier" || font === "consolas" ? "courier" : SERIFS.includes(font) ? "times" : "arial");

export const LINE_HEIGHT = { tight: 1.2, normal: 1.45, relaxed: 1.75 } as const;
/** In points. */
export const MARGIN_POINTS = { narrow: 36, normal: 56, wide: 86 } as const;
export const PAGE_POINTS = { a4: [595, 842], letter: [612, 792] } as const;
export const HTML_WIDTH = { narrow: "38rem", medium: "52rem", full: "none" } as const;
/** Heading sizes as a multiple of body text, for levels 1 to 6. */
export const HEADING_SCALE = [1.9, 1.5, 1.25, 1.1, 1, 1];
export const LINK_COLOR = "#0563c1";
/** Body text on a slide, and its title, in points. */
export const SLIDE_POINTS = { text: 14, title: 26 } as const;

export const DEFAULT_STYLE: OutputStyle = {
  font: "arial",
  fontSize: 11,
  textColor: "#262626",
  headingColor: "#1f3a5f",
  background: "#ffffff",
  headerFill: "#1f3a5f",
  headerText: "#ffffff",
  banded: true,
  bandFill: "#eef3f8",
  borders: "rows",
  borderColor: "#c9d3de",
  firstRowHeader: true,
  freezeHeader: true,
  filters: false,
  spacing: "normal",
  pageSize: "a4",
  margins: "normal",
  pageNumbers: true,
  width: "medium",
};

/** What plain output looks like in a PDF, and in the preview. */
export const PLAIN_STYLE: OutputStyle = {
  ...DEFAULT_STYLE,
  textColor: "#262626",
  headingColor: "#262626",
  headerFill: "#ffffff",
  headerText: "#262626",
  banded: false,
  borders: "all",
  borderColor: "#999999",
  firstRowHeader: false,
  freezeHeader: false,
  pageSize: "letter",
  pageNumbers: false,
};

/** Plain Office files start the way Microsoft's own blank ones do. */
const OFFICE_PLAIN: Record<string, Partial<OutputStyle>> = {
  docx: { font: "aptos", fontSize: 12, textColor: "#000000", headingColor: "#0f4761", pageSize: "a4" },
  pptx: { font: "aptos", textColor: "#000000", headingColor: "#000000" },
  xlsx: { font: "aptosNarrow", textColor: "#000000", headingColor: "#000000" },
  html: { font: "aptos" },
};
export const plainStyle = (format: string): OutputStyle => ({ ...PLAIN_STYLE, ...OFFICE_PLAIN[format] });

/** In points, as in a blank Word document. */
const WORD_HEADINGS = [20, 16, 14, 12, 12, 12];
/** How a heading looks. Without a style, Word and PowerPoint have a font of their own for them. */
export function headingLook(format: string, style: OutputStyle | null | undefined, level: number): { font: FontKey; points: number; bold: boolean } {
  const office = !style && (format === "docx" || format === "pptx");
  const { font, fontSize } = style ?? plainStyle(format);
  return {
    font: office ? "aptosDisplay" : font,
    points: format === "pptx" ? SLIDE_POINTS.title : office ? WORD_HEADINGS[level - 1]! : fontSize * HEADING_SCALE[level - 1]!,
    bold: !office,
  };
}

export interface StylePreset {
  key: string;
  name: string;
  description: string;
  style: Partial<OutputStyle>;
  /** Slides are seen from across a room, so some looks invert there. */
  slides?: Partial<OutputStyle>;
}

export const STYLE_PRESETS: StylePreset[] = [
  { key: "boardroom", name: "Boardroom", description: "Navy headings and striped tables", style: {} },
  {
    key: "ledger",
    name: "Ledger",
    description: "Green, compact, with filters in Excel",
    style: {
      font: "calibri", headingColor: "#14532d", headerFill: "#166534", bandFill: "#edf7f0", borders: "all",
      borderColor: "#bcd6c5", filters: true, spacing: "tight", margins: "narrow",
    },
  },
  {
    key: "editorial",
    name: "Editorial",
    description: "Georgia, wide margins, room to read",
    style: {
      font: "georgia", fontSize: 12, textColor: "#2b2622", headingColor: "#7c2d12", background: "#fffdf9", headerFill: "#f3e8dc",
      headerText: "#5f2410", banded: false, bandFill: "#faf4ec", borderColor: "#d9c7b4", spacing: "relaxed", margins: "wide", width: "narrow",
    },
  },
  {
    key: "minimal",
    name: "Minimal",
    description: "Black on white with thin lines",
    style: {
      textColor: "#333333", headingColor: "#111111", headerFill: "#ffffff", headerText: "#111111", banded: false,
      bandFill: "#f6f6f6", borderColor: "#cfcfcf",
    },
  },
  {
    key: "midnight",
    name: "Midnight",
    description: "Charcoal and amber, dark on slides",
    style: {
      font: "verdana", fontSize: 10, textColor: "#27272a", headingColor: "#92400e", headerFill: "#27272a", headerText: "#fcd34d",
      bandFill: "#f4f4f5", borders: "none", borderColor: "#d4d4d8",
    },
    slides: {
      background: "#18181b", textColor: "#f4f4f5", headingColor: "#fcd34d", headerFill: "#fcd34d", headerText: "#18181b",
      bandFill: "#27272a", borderColor: "#3f3f46",
    },
  },
];

/** Replaces what a format can't do, such as fonts a PDF has no copy of. */
export function fitStyle(style: OutputStyle, format: StyledFormat): OutputStyle {
  return format === "pdf" ? { ...style, font: toPdfFont(style.font) } : style;
}

export function getPresetStyle(key: string, format: StyledFormat): OutputStyle | null {
  const preset = STYLE_PRESETS.find((p) => p.key === key);
  if (!preset) return null;
  return fitStyle({ ...DEFAULT_STYLE, ...preset.style, ...(format === "pptx" && preset.slides) }, format);
}

/** A color without its "#", as Office files write it. */
export const bare = (hex: string) => hex.slice(1).toUpperCase();

/** The stylesheet for HTML and EPUB. Every value is a checked color, a number or one of our own strings. */
export function styleToCss(style: OutputStyle, format: "html" | "epub"): string {
  const line = style.borders === "none" ? "none" : `1px solid ${style.borderColor}`;
  const page =
    format === "html"
      ? `font-size: ${style.fontSize}pt; background: ${style.background}; max-width: ${HTML_WIDTH[style.width]}; margin: 0 auto; padding: 2rem 1.25rem;`
      : "";
  return [
    format === "html" ? `html { background: ${style.background} }` : "",
    `body { font-family: ${FONTS[style.font].css}; line-height: ${LINE_HEIGHT[style.spacing]}; color: ${style.textColor}; overflow-wrap: break-word; ${page} }`,
    `h1, h2, h3, h4, h5, h6 { color: ${style.headingColor}; line-height: 1.25 }`,
    "table { border-collapse: collapse; width: 100%; margin: 1em 0 }",
    `td, th { padding: 0.4em 0.65em; text-align: left; vertical-align: top; ${style.borders === "all" ? "border" : "border-bottom"}: ${line} }`,
    `th { background: ${style.headerFill}; color: ${style.headerText} }`,
    style.banded ? `tr:nth-child(odd) td { background: ${style.bandFill} }` : "",
    "pre { white-space: pre-wrap }",
  ]
    .filter(Boolean)
    .join("\n");
}
