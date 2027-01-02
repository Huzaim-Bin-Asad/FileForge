import JSZip from "jszip";
import { ConversionError } from "./errors";
import { DEFAULT_STYLE, FONTS, MAX_FONT_SIZE, MIN_FONT_SIZE, type FontKey, type OutputStyle } from "./style";

/**
 * Reads the look of an Office file, so it can start a template: fonts, colors,
 * table style and page setup. None of the file's text is kept. Anything it
 * doesn't say, or says in a way this doesn't follow, stays at the default.
 */
export const STYLE_SOURCES = ["xlsx", "docx", "pptx"] as const;
export type StyleSource = (typeof STYLE_SOURCES)[number];

/** Office files are zips, and a small one can unpack to gigabytes. */
const MAX_PART_BYTES = 30 * 1024 * 1024;

type Found = Partial<OutputStyle>;

const attr = (tag: string | undefined, name: string) => tag?.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
/** The first element called `name`, with what is inside it. */
const element = (xml: string | undefined, name: string) =>
  xml?.match(new RegExp(`<${name}(?:\\s[^>]*?)?(?:/>|>[\\s\\S]*?</${name}>)`))?.[0];
const hex = (value: string | undefined) => (value && /^[0-9a-f]{6}$/i.test(value) ? `#${value.toLowerCase()}` : undefined);
const clampSize = (points: number) => (points > 0 ? Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(points))) : undefined);

/** The closest font we offer: the same one, or one of the same kind. */
function toFont(name: string | undefined): FontKey | undefined {
  if (!name || name.startsWith("+")) return undefined;
  const lower = name.toLowerCase();
  const same = (Object.keys(FONTS) as FontKey[]).find((key) => FONTS[key].family.toLowerCase() === lower);
  if (same) return same;
  if (/mono|courier|consol|menlo|code/.test(lower)) return "courier";
  if (/georgia|garamond|palatino|book antiqua|baskerville|merriweather/.test(lower)) return "georgia";
  if (/times|cambria|serif|roman|century|didot|minion/.test(lower) && !/sans/.test(lower)) return "times";
  if (/verdana|tahoma|segoe|trebuchet/.test(lower)) return "verdana";
  if (/aptos|bierstadt/.test(lower)) return "aptos";
  if (/calibri|carlito|candara|corbel/.test(lower)) return "calibri";
  return "arial";
}

interface Theme {
  colors: Record<string, string | undefined>;
  major?: string;
  minor?: string;
}

function readTheme(xml: string | undefined): Theme {
  const colors: Theme["colors"] = {};
  for (const name of ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"]) {
    const tag = element(xml, `a:${name}`);
    colors[name] = hex(tag?.match(/srgbClr val="([^"]*)"/)?.[1] ?? tag?.match(/lastClr="([^"]*)"/)?.[1]);
  }
  const latin = (font: string) => element(xml, font)?.match(/<a:latin[^>]*typeface="([^"]*)"/)?.[1];
  return { colors, major: latin("a:majorFont"), minor: latin("a:minorFont") };
}

/** Lightens (or darkens, when negative) the way Excel's theme tints do, near enough to recognize. */
function tinted(color: string | undefined, tint: number): string | undefined {
  if (!color || !tint) return color;
  const n = parseInt(color.slice(1), 16);
  return `#${[n >> 16, n >> 8, n]
    .map((v) => v & 255)
    .map((v) => Math.round(tint > 0 ? v + (255 - v) * Math.min(tint, 1) : v * (1 + Math.max(tint, -1))))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

/* ---------- Excel ---------- */

/** In the order Excel numbers them, which swaps dark and light. */
const XLSX_THEME = ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"];

function readXlsxStyle(styles: string | undefined, sheet: string | undefined, theme: Theme): Found {
  const color = (tag: string | undefined) => {
    const themed = attr(tag, "theme");
    return themed === undefined ? hex(attr(tag, "rgb")?.slice(-6)) : tinted(theme.colors[XLSX_THEME[Number(themed)] ?? ""], Number(attr(tag, "tint") ?? 0));
  };
  const list = (group: string, name: string) =>
    [...(element(styles, group) ?? "").matchAll(new RegExp(`<${name}(?:\\s[^>]*?)?(?:/>|>[\\s\\S]*?</${name}>)`, "g"))].map((m) => m[0]);
  const fonts = list("fonts", "font");
  const fills = list("fills", "fill");
  const borders = list("borders", "border");
  const formats = list("cellXfs", "xf");

  const look = (styleIndex: number) => {
    const xf = formats[styleIndex];
    const font = fonts[Number(attr(xf, "fontId") ?? 0)];
    const fill = fills[Number(attr(xf, "fillId") ?? 0)];
    const border = borders[Number(attr(xf, "borderId") ?? 0)];
    const edge = (side: string) => {
      const tag = element(border, side);
      return attr(tag, "style") ? (color(tag?.match(/<color[^>]*>/)?.[0]) ?? "#000000") : undefined;
    };
    return {
      font: toFont(attr(font?.match(/<name[^>]*>/)?.[0], "val")),
      size: clampSize(Number(attr(font?.match(/<sz[^>]*>/)?.[0], "val"))),
      text: color(font?.match(/<color[^>]*>/)?.[0]),
      fill: /patternType="solid"/.test(fill ?? "") ? color(fill?.match(/<fgColor[^>]*>/)?.[0]) : undefined,
      bottom: edge("bottom"),
      left: edge("left"),
    };
  };

  // The style of each row's first cell. The first row with two or more cells is taken as the header.
  const rows = [...(sheet ?? "").slice(0, 2_000_000).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].slice(0, 40).map((m) => [...m[1]!.matchAll(/<c\b[^>]*>/g)].map((c) => c[0]));
  const start = rows.findIndex((cells) => cells.length > 1);
  if (start < 0) return {};
  const lookAt = (row: number) => (rows[row]?.[0] ? look(Number(attr(rows[row]![0], "s") ?? 0)) : undefined);
  const header = lookAt(start)!;
  const [first, second] = [lookAt(start + 1), lookAt(start + 2)];
  const body = first ?? header;
  const band = first?.fill !== second?.fill ? (second?.fill ?? first?.fill) : undefined;
  return {
    font: body.font,
    fontSize: body.size,
    textColor: body.text,
    headingColor: header.fill && header.fill !== "#ffffff" ? header.fill : header.text,
    headerFill: header.fill ?? "#ffffff",
    headerText: header.text ?? (header.fill ? undefined : "#111111"),
    banded: band !== undefined,
    bandFill: band,
    borders: body.left ? "all" : body.bottom ? "rows" : "none",
    borderColor: body.bottom ?? body.left,
    freezeHeader: /<pane\b[^>]*state="frozen"/.test(sheet ?? ""),
    filters: /<autoFilter\b/.test(sheet ?? ""),
  };
}

/* ---------- Word ---------- */

function readDocxStyle(styles: string | undefined, document: string | undefined, theme: Theme): Found {
  const fontOf = (xml: string | undefined) => {
    const tag = xml?.match(/<w:rFonts\b[^>]*>/)?.[0];
    const themed = attr(tag, "w:asciiTheme");
    return attr(tag, "w:ascii") ?? (themed ? (themed.startsWith("major") ? theme.major : theme.minor) : undefined);
  };
  const colorOf = (xml: string | undefined) => hex(attr(xml?.match(/<w:color\b[^>]*>/)?.[0], "w:val"));
  const styleOf = (id: string) => styles?.match(new RegExp(`<w:style\\b[^>]*w:styleId="${id}"[\\s\\S]*?</w:style>`))?.[0];
  const defaults = element(styles, "w:docDefaults");
  const normal = styleOf("Normal");
  const sizeOf = (xml: string | undefined) => Number(attr(xml?.match(/<w:sz\b[^>]*>/)?.[0], "w:val")) / 2 || 0;

  const section = [...(document ?? "").matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)].at(-1)?.[0];
  const pageHeight = Number(attr(section?.match(/<w:pgSz\b[^>]*>/)?.[0], "w:h"));
  const left = Number(attr(section?.match(/<w:pgMar\b[^>]*>/)?.[0], "w:left")) / 20;

  const table = element(document, "w:tbl");
  const cells = [...(table ?? "").matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].slice(0, 3).map((m) => element(m[0], "w:tc"));
  const fillOf = (cell: string | undefined) => hex(attr(cell?.match(/<w:shd\b[^>]*>/)?.[0], "w:fill"));
  const [header, first, second] = cells;
  const band = fillOf(first) !== fillOf(second) ? (fillOf(second) ?? fillOf(first)) : undefined;
  const headerFill = fillOf(header);
  const edges = element(table, "w:tblBorders");
  const edge = (side: string) => {
    const tag = edges?.match(new RegExp(`<w:${side}\\b[^>]*>`))?.[0];
    return tag && !/w:val="(none|nil)"/.test(tag) ? tag : undefined;
  };
  return {
    font: toFont(fontOf(normal) ?? fontOf(defaults)),
    fontSize: clampSize(sizeOf(normal) || sizeOf(defaults)),
    textColor: colorOf(normal) ?? colorOf(defaults),
    headingColor: colorOf(styleOf("Heading1")),
    ...(headerFill && { headerFill, headerText: colorOf(header) }),
    ...(cells.length > 2 && { banded: band !== undefined, bandFill: band }),
    ...(edges && {
      borders: edge("insideV") ? "all" : edge("insideH") ? "rows" : "none",
      borderColor: hex(attr(edge("insideH") ?? edge("bottom"), "w:color")),
    }),
    ...(pageHeight && { pageSize: Math.abs(pageHeight - 15840) < Math.abs(pageHeight - 16838) ? "letter" : "a4" }),
    ...(left > 0 && { margins: left < 46 ? "narrow" : left > 75 ? "wide" : "normal" }),
  };
}

/* ---------- PowerPoint ---------- */

/** `layers` are the parts that can set a background, the one that wins first. */
function readPptxStyle(master: string, layers: (string | undefined)[], theme: Theme): Found {
  const map = master?.match(/<p:clrMap\b[^>]*>/)?.[0];
  const color = (xml: string | undefined) => {
    const direct = hex(xml?.match(/srgbClr val="([^"]*)"/)?.[1]);
    if (direct) return direct;
    const named = xml?.match(/schemeClr val="([^"]*)"/)?.[1];
    return named && theme.colors[attr(map, named) ?? named];
  };
  const background = layers.map((xml) => color(element(xml, "p:bg"))).find(Boolean) ?? theme.colors[attr(map, "bg1") ?? "lt1"];
  const text = color(element(element(master, "p:bodyStyle"), "a:solidFill")) ?? theme.colors[attr(map, "tx1") ?? "dk1"];
  const accent = theme.colors.accent1;
  return {
    font: toFont(theme.minor),
    background,
    textColor: text,
    headingColor: color(element(element(master, "p:titleStyle"), "a:solidFill")) ?? text,
    ...(accent && { headerFill: accent, headerText: isLight(accent) ? "#111111" : "#ffffff" }),
    // The default stripe is pale, which would hide light text.
    ...(background && !isLight(background) && { bandFill: tinted(background, 0.12), borderColor: tinted(background, 0.3) }),
  };
}

function isLight(color: string): boolean {
  const n = parseInt(color.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 150;
}

/* ---------- */

const UNREADABLE = "We couldn’t read the style of that file. It may be damaged or password-protected.";

export async function styleFromFile(buffer: Buffer, format: StyleSource): Promise<OutputStyle> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new ConversionError(UNREADABLE, 422);
  }
  const names = Object.keys(zip.files).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const read = async (pattern: RegExp): Promise<string | undefined> => {
    const file = zip.file(names.find((name) => pattern.test(name)) ?? "");
    if (!file) return undefined;
    // JSZip knows the unpacked size from the zip's own listing, but has no public way to ask.
    const size = (file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
    if (size > MAX_PART_BYTES) throw new ConversionError("That file is too large to read a style from.", 422);
    return file.async("string");
  };

  const theme = readTheme(await read(/\/theme\/theme\d+\.xml$/));
  let found: Found;
  if (format === "xlsx") found = readXlsxStyle(await read(/^xl\/styles\.xml$/), await read(/^xl\/worksheets\/[^/]+\.xml$/), theme);
  else if (format === "docx") {
    const document = await read(/^word\/document\.xml$/);
    if (!document) throw new ConversionError(UNREADABLE, 422);
    found = readDocxStyle(await read(/^word\/styles\.xml$/), document, theme);
  } else {
    const master = await read(/^ppt\/slideMasters\/[^/]+\.xml$/);
    if (!master) throw new ConversionError(UNREADABLE, 422);
    const slide = await read(/^ppt\/slides\/slide\d+\.xml$/);
    const layoutName = (await read(/^ppt\/slides\/_rels\/slide\d+\.xml\.rels$/))?.match(/slideLayouts\/(slideLayout\d+\.xml)"/)?.[1];
    const layout = layoutName && (await read(new RegExp(`^ppt/slideLayouts/${layoutName.replace(".", "\\.")}$`)));
    found = readPptxStyle(master, [slide, layout, master], theme);
  }
  if (format === "xlsx" && !names.includes("xl/workbook.xml")) throw new ConversionError(UNREADABLE, 422);
  return { ...DEFAULT_STYLE, ...Object.fromEntries(Object.entries(found).filter(([, value]) => value !== undefined)) };
}
