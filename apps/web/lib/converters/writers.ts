import {
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import ExcelJS from "exceljs";
import PptxGenJS from "pptxgenjs";
import { type Block, type Run, type Section, plainText } from "./document";
import { buildEpubBuffer, type EpubChapter } from "./epub";
import { ConversionError } from "./errors";
import { escapeHtml } from "./html";
import { writePdf } from "./pdfWriter";
import {
  DEFAULT_STYLE,
  FONTS,
  HEADING_SCALE,
  LINE_HEIGHT,
  MARGIN_POINTS,
  PAGE_POINTS,
  bare,
  styleToCss,
  type OutputStyle,
} from "./style";

const bullet = (block: Extract<Block, { type: "item" }>, mark = "-") => (block.ordered ? `${block.index}.` : mark);

/** The document as one stream, with section titles as headings. */
function flow(sections: Section[]): Block[] {
  return sections.flatMap(({ title, blocks }) =>
    title ? [{ type: "heading" as const, level: 1, runs: [{ text: title }] }, ...blocks] : blocks
  );
}

/** Joins blocks with a blank line, except between items of one list. */
function joinBlocks(blocks: Block[], write: (block: Block) => string): string {
  return blocks
    .map((block, i) => (i === 0 ? "" : block.type === "item" && blocks[i - 1]!.type === "item" ? "\n" : "\n\n") + write(block))
    .join("")
    .concat("\n");
}

/* ---------- Text ---------- */

const MAX_ALIGNED = 60;

function tableToText(rows: string[][]): string {
  const cells = rows.map((row) => row.map((cell) => cell.replace(/\n/g, " ")));
  const widths = cells[0]!.map((_, c) => cells.reduce((max, row) => Math.max(max, row[c]!.length), 0));
  // Padding a table with very long cells makes it harder to read, not easier.
  if (widths.some((w) => w > MAX_ALIGNED)) return cells.map((row) => row.join("\t")).join("\n");
  return cells.map((row) => row.map((cell, c) => cell.padEnd(widths[c]! + 2)).join("").trimEnd()).join("\n");
}

function writeTxt(sections: Section[]): Buffer {
  const text = joinBlocks(flow(sections), (block) => {
    if (block.type === "table") return tableToText(block.rows);
    const body = plainText(block.runs);
    return block.type === "item" ? `${"  ".repeat(block.depth)}${bullet(block)} ${body}` : body;
  });
  return Buffer.from(text, "utf-8");
}

/* ---------- Markdown ---------- */

const escapeMarkdown = (text: string) =>
  text.replace(/([\\`*[\]<]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}]))/gu, "\\$1").replace(/&(?=#?\w+;)/g, "\\&");
/** Marks that only mean something at the start of a line. */
const escapeLineStart = (line: string) => line.replace(/^(#{1,6} |[-+] |>|=+$|-+$|~{3})/, "\\$1").replace(/^(\d+)([.)] )/, "$1\\$2");

function runToMarkdown({ text, bold, italic, href }: Run): string {
  const mark = `${bold ? "**" : ""}${italic ? "*" : ""}`;
  // Marks have to touch the words they style, and can't cross a line break.
  const styled = text
    .split("\n")
    .map((line) => {
      const [, before, body, after] = line.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
      if (!body) return line;
      const inner = `${mark}${escapeMarkdown(body)}${[...mark].reverse().join("")}`;
      return `${before}${href ? `[${inner}](${href.replace(/[\s()<>]/g, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`)})` : inner}${after}`;
    });
  return styled.join("\n");
}

function runsToMarkdown(runs: Run[], indent = ""): string {
  return runs.map(runToMarkdown).join("").split("\n").map(escapeLineStart).join(`  \n${indent}`);
}

function writeMd(sections: Section[]): Buffer {
  const markdown = joinBlocks(flow(sections), (block) => {
    switch (block.type) {
      case "heading":
        return `${"#".repeat(block.level)} ${block.runs.map(runToMarkdown).join("").replace(/\n/g, " ")}`;
      case "item": {
        const indent = "    ".repeat(block.depth);
        return `${indent}${bullet(block)} ${runsToMarkdown(block.runs, `${indent}    `)}`;
      }
      case "table": {
        const [head, ...rest] = block.rows.map(
          (row) => `| ${row.map((cell) => escapeMarkdown(cell).replace(/\|/g, "\\|").replace(/\n/g, "<br>")).join(" | ")} |`
        );
        return [head, `| ${block.rows[0]!.map(() => "---").join(" | ")} |`, ...rest].join("\n");
      }
      case "paragraph": {
        if (!block.pre) return runsToMarkdown(block.runs);
        const code = plainText(block.runs);
        const fence = "`".repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
        return `${fence}\n${code}\n${fence}`;
      }
    }
  });
  return Buffer.from(markdown, "utf-8");
}

/* ---------- HTML and EPUB ---------- */

function runsToHtml(runs: Run[]): string {
  return runs
    .map(({ text, bold, italic, href }) => {
      let html = escapeHtml(text).replace(/\n/g, "<br/>");
      if (italic) html = `<em>${html}</em>`;
      if (bold) html = `<strong>${html}</strong>`;
      return href ? `<a href="${escapeHtml(href)}">${html}</a>` : html;
    })
    .join("");
}

/** Well-formed as XHTML too, which EPUB requires. */
function blocksToHtml(blocks: Block[]): string {
  let html = "";
  /** The lists still open, outermost first. */
  const open: string[] = [];
  const closeTo = (depth: number) => {
    while (open.length > depth) html += `</li></${open.pop()}>\n`;
  };

  for (const block of blocks) {
    if (block.type === "item") {
      const list = block.ordered ? "ol" : "ul";
      const depth = Math.min(block.depth, open.length);
      closeTo(depth + 1);
      if (open[depth] && open[depth] !== list) closeTo(depth);
      if (open[depth]) html += "</li>\n";
      else {
        html += block.ordered && block.index !== 1 ? `<ol start="${block.index}">\n` : `<${list}>\n`;
        open.push(list);
      }
      html += `<li>${runsToHtml(block.runs)}`;
      continue;
    }
    closeTo(0);
    if (block.type === "heading") html += `<h${block.level}>${runsToHtml(block.runs)}</h${block.level}>\n`;
    else if (block.type === "table") {
      const rows = block.rows.map((row, i) => {
        const tag = block.header && i === 0 ? "th" : "td";
        return `<tr>${row.map((cell) => `<${tag}>${escapeHtml(cell).replace(/\n/g, "<br/>")}</${tag}>`).join("")}</tr>`;
      });
      html += `<table>\n${rows.join("\n")}\n</table>\n`;
    } else if (block.pre) html += `<pre>${escapeHtml(plainText(block.runs))}</pre>\n`;
    else html += `<p>${runsToHtml(block.runs)}</p>\n`;
  }
  closeTo(0);
  return html;
}

const PLAIN_CSS = "table { border-collapse: collapse } td, th { border: 1px solid #999; padding: 4px 8px; text-align: left }";

function writeHtml(sections: Section[], name: string, style?: OutputStyle): Buffer {
  return Buffer.from(
    `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(name)}</title>
<style>${style ? styleToCss(style, "html") : PLAIN_CSS}</style>
</head>
<body>
${blocksToHtml(flow(sections))}</body>
</html>
`,
    "utf-8"
  );
}

/** Starts a new chapter at the biggest headings, or one level down when there is only one, as with a title. */
function toChapters(blocks: Block[], name: string): Section[] {
  const levels = blocks.flatMap((b) => (b.type === "heading" ? [b.level] : []));
  const split = [1, 2, 3, 4, 5, 6].find((level) => levels.filter((l) => l === level).length > 1) ?? Math.min(...levels, 6);
  const chapters: Section[] = [];
  for (const block of blocks) {
    if (block.type === "heading" && block.level <= split) chapters.push({ title: plainText(block.runs).replace(/\n/g, " "), blocks: [] });
    else if (chapters.length) chapters.at(-1)!.blocks.push(block);
    else chapters.push({ title: name, blocks: [block] });
  }
  return chapters;
}

function writeEpub(sections: Section[], name: string, style?: OutputStyle): Promise<Buffer> {
  const chapters = sections.length === 1 && !sections[0]!.title ? toChapters(sections[0]!.blocks, name) : sections;
  return buildEpubBuffer(
    chapters.map(({ title, blocks }, i): EpubChapter => ({ title: title || `Chapter ${i + 1}`, body: blocksToHtml(blocks) })),
    name,
    style && styleToCss(style, "epub")
  );
}

/* ---------- Word ---------- */

const HEADINGS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
];

/** The space between the margins of docx's default A4 page, in twentieths of a point. */
const PAGE_TWIPS = 9026;

/** Shares the page between columns by how much they hold. Not every viewer works this out itself. */
function columnWidths(rows: string[][], page: number): number[] {
  const weights = rows[0]!.map((_, c) => rows.reduce((max, row) => Math.max(max, Math.min(row[c]!.length, 40)), 6));
  const total = weights.reduce((sum, w) => sum + w, 0);
  return weights.map((w) => Math.floor((w / total) * page));
}

function wordRuns(runs: Run[], font?: string) {
  return runs.map(({ text, bold, italic, href }) => {
    const pieces = text.split("\n").map(
      (piece, i) =>
        new TextRun({ text: piece, bold, italics: italic, font, break: i > 0 ? 1 : undefined, style: href ? "Hyperlink" : undefined })
    );
    return href ? [new ExternalHyperlink({ link: href, children: pieces })] : pieces;
  }).flat();
}

/** Document-wide fonts, colors and page setup. Sizes are in half points, lengths in twentieths of a point. */
function wordSetup(style: OutputStyle) {
  const font = FONTS[style.font].family;
  const [width, height] = PAGE_POINTS[style.pageSize].map((points) => points * 20) as [number, number];
  const margin = MARGIN_POINTS[style.margins] * 20;
  const body = { font, size: style.fontSize * 2, color: bare(style.textColor) };
  const heading = (level: number) => ({
    run: { font, bold: true, color: bare(style.headingColor), size: Math.round(style.fontSize * HEADING_SCALE[level - 1]! * 2) },
    paragraph: { spacing: { before: 240, after: 100 } },
  });
  return {
    textWidth: width - margin * 2,
    page: { size: { width, height }, margin: { top: margin, bottom: margin, left: margin, right: margin } },
    styles: {
      // Repeats the document defaults, which some viewers ignore.
      paragraphStyles: [{ id: "Normal", name: "Normal", quickFormat: true, run: body }],
      default: {
        document: {
          run: body,
          // 240 is single spacing, which is already about 1.15 times the text size.
          paragraph: { spacing: { line: Math.round((LINE_HEIGHT[style.spacing] / 1.15) * 240) } },
        },
        heading1: heading(1),
        heading2: heading(2),
        heading3: heading(3),
        heading4: heading(4),
        heading5: heading(5),
        heading6: heading(6),
      },
    },
  };
}

function writeDocx(sections: Section[], name: string, style?: OutputStyle): Promise<Buffer> {
  const setup = style && wordSetup(style);
  const textWidth = setup?.textWidth ?? PAGE_TWIPS;
  const border = { style: BorderStyle.SINGLE, size: 4, color: style ? bare(style.borderColor) : "999999" };
  const none = { style: BorderStyle.NONE, size: 0, color: "auto" };
  const rowLine = style?.borders === "none" ? none : border;
  const side = style && style.borders !== "all" ? none : border;
  const cellLook = (isHeader: boolean, band: boolean) => {
    const fill = !style ? null : isHeader ? style.headerFill : band && style.banded ? style.bandFill : null;
    return fill ? { shading: { type: ShadingType.CLEAR, color: "auto", fill: bare(fill) } } : {};
  };
  const children = sections.flatMap(({ title, blocks }, s) => {
    const titled = title
      ? [new Paragraph({ heading: HEADINGS[0], pageBreakBefore: s > 0, children: [new TextRun(title)] })]
      : [];
    return [
      ...titled,
      ...blocks.flatMap((block): (Paragraph | Table)[] => {
        switch (block.type) {
          case "heading":
            return [new Paragraph({ heading: HEADINGS[block.level - 1], children: wordRuns(block.runs) })];
          case "item":
            return [
              block.ordered
                ? new Paragraph({
                    indent: { left: 720 * (block.depth + 1), hanging: 360 },
                    children: [new TextRun(`${block.index}. `), ...wordRuns(block.runs)],
                  })
                : new Paragraph({ bullet: { level: Math.min(block.depth, 8) }, children: wordRuns(block.runs) }),
            ];
          case "table": {
            const widths = columnWidths(block.rows, textWidth);
            return [
              new Table({
                width: { size: textWidth, type: WidthType.DXA },
                columnWidths: widths,
                borders: { top: rowLine, bottom: rowLine, left: side, right: side, insideHorizontal: rowLine, insideVertical: side },
                rows: block.rows.map(
                  (row, r) =>
                    new TableRow({
                      tableHeader: (block.header && r === 0) || undefined,
                      children: row.map(
                        (cell, c) =>
                          new TableCell({
                            ...cellLook(block.header && r === 0, (r - (block.header ? 1 : 0)) % 2 === 1),
                            ...(style && { margins: { top: 50, bottom: 50, left: 100, right: 100 } }),
                            width: { size: widths[c]!, type: WidthType.DXA },
                            children: cell
                              .split("\n")
                              .map((line) => new Paragraph({ children: [new TextRun({ text: line, bold: block.header && r === 0, color: style && block.header && r === 0 ? bare(style.headerText) : undefined })] })),
                          })
                      ),
                    })
                ),
              }),
              // Without a paragraph between them Word joins two tables into one.
              new Paragraph({}),
            ];
          }
          case "paragraph":
            return [new Paragraph({ spacing: { after: 120 }, children: wordRuns(block.runs, block.pre ? "Courier New" : undefined) })];
        }
      }),
    ];
  });
  return Packer.toBuffer(new Document({ title: name, styles: setup?.styles, sections: [{ properties: setup && { page: setup.page }, children }] }));
}

/* ---------- Excel ---------- */

const MAX_CELL_TEXT = 32_767;
const MAX_SHEET_ROWS = 1_048_576;

/** Real numbers can be summed. Codes with leading zeros and IDs too long to be exact stay text. */
const isNumber = (text: string) => text.length <= 16 && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(text);

function sheetNamer() {
  const used = new Set<string>();
  return (title: string) => {
    const base = title.replace(/[:\\/?*[\]\n]/g, " ").trim().slice(0, 31).replace(/^'+|'+$/g, "").trim() || "Sheet";
    let candidate = base;
    // Excel compares names without case, and keeps "History" for itself.
    for (let n = 2; used.has(candidate.toLowerCase()) || candidate.toLowerCase() === "history"; n++) {
      const suffix = ` (${n})`;
      candidate = base.slice(0, 31 - suffix.length) + suffix;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  };
}

type RowKind = "header" | "row" | "band" | "heading" | "text";

/** Cells that look alike share one style object, which keeps big sheets small in memory. */
function cellStyles(style: OutputStyle) {
  const made = new Map<string, Partial<ExcelJS.Style>>();
  const argb = (hex: string) => ({ argb: `FF${bare(hex)}` });
  const line = { style: "thin" as const, color: argb(style.borderColor) };
  return (kind: RowKind, wrapText: boolean, numFmt?: string) => {
    const key = `${kind}|${wrapText}|${numFmt ?? ""}`;
    let look = made.get(key);
    if (!look) {
      const inTable = kind === "header" || kind === "row" || kind === "band";
      const fill = kind === "header" ? style.headerFill : kind === "band" && style.banded ? style.bandFill : null;
      look = {
        font: {
          name: FONTS[style.font].family,
          size: kind === "heading" ? Math.round(style.fontSize * 1.3) : style.fontSize,
          bold: kind === "header" || kind === "heading",
          color: argb(kind === "header" ? style.headerText : kind === "heading" ? style.headingColor : style.textColor),
        },
        ...(fill && { fill: { type: "pattern" as const, pattern: "solid" as const, fgColor: argb(fill) } }),
        ...(inTable && style.borders === "all" && { border: { top: line, bottom: line, left: line, right: line } }),
        ...(inTable && style.borders === "rows" && { border: { bottom: line } }),
        ...(inTable && { alignment: { vertical: "top" as const, wrapText } }),
        ...(numFmt && { numFmt }),
      };
      made.set(key, look);
    }
    return look;
  };
}

/** Everything in reading order: table cells in columns, and other text one line to a row. */
async function writeXlsx(sections: Section[], _name?: string, style?: OutputStyle): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const nameSheet = sheetNamer();
  const look = style && cellStyles(style);

  for (const { title, blocks } of sections) {
    const sheet = workbook.addWorksheet(nameSheet(title ?? "Sheet1"));
    const widths: number[] = [];
    const addRow = (cells: string[], bold = false, kind: RowKind = "text") => {
      if (sheet.rowCount >= MAX_SHEET_ROWS) throw new ConversionError("This file has more rows than an Excel sheet can hold.", 422);
      const row = sheet.addRow(cells.map((cell) => (isNumber(cell) ? Number(cell) : cell.slice(0, MAX_CELL_TEXT))));
      const wrap = cells.length > 1 && cells.some((cell) => cell.includes("\n"));
      // Shows 1.50 as it was written, not as 1.5.
      const numFmt = (cell: string) => (isNumber(cell) && cell.includes(".") ? `0.${"0".repeat(cell.split(".")[1]!.length)}` : undefined);
      if (look) cells.forEach((cell, c) => (row.getCell(c + 1).style = look(kind, wrap, numFmt(cell))));
      else {
        cells.forEach((cell, c) => {
          const format = numFmt(cell);
          if (format) row.getCell(c + 1).numFmt = format;
        });
        if (bold) row.font = { bold: true };
      }
      if (cells.length > 1) {
        cells.forEach((cell, c) => (widths[c] = Math.max(widths[c] ?? 0, ...cell.split("\n").map((l) => l.length))));
        if (wrap && !look) row.alignment = { wrapText: true, vertical: "top" };
      }
      // Excel caps what one cell can hold, so the rest goes in the row below.
      if (cells.some((cell) => cell.length > MAX_CELL_TEXT)) addRow(cells.map((cell) => cell.slice(MAX_CELL_TEXT)), bold, kind);
    };

    // A sheet name is cut at 31 characters; write a longer title out in full.
    if (title && title.length > 31) addRow([title], true, "heading");
    let tables = 0;
    for (const block of blocks) {
      if (block.type === "table") {
        const headerRow = sheet.rowCount + 1;
        block.rows.forEach((row, r) => {
          const isHeader = block.header && r === 0;
          addRow(row, isHeader, isHeader ? "header" : (r - (block.header ? 1 : 0)) % 2 === 1 ? "band" : "row");
        });
        // A sheet can freeze and filter only one table, so it is the first.
        if (style && block.header && tables++ === 0) {
          // Further down, freezing would pin everything above it and leave little room to scroll.
          if (style.freezeHeader && headerRow <= 5) sheet.views = [{ state: "frozen", ySplit: headerRow }];
          if (style.filters && block.rows.length > 1) {
            sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: sheet.rowCount, column: block.rows[0]!.length } };
          }
        }
      } else {
        const lead = block.type === "item" ? `${"  ".repeat(block.depth)}${bullet(block, "•")} ` : "";
        for (const line of (lead + plainText(block.runs)).split("\n")) if (line.trim()) addRow([line], block.type === "heading", block.type === "heading" ? "heading" : "text");
      }
    }
    widths.forEach((width, c) => (sheet.getColumn(c + 1).width = Math.min(Math.max((width + (style?.filters ? 4 : 2)) * ((style?.fontSize ?? 11) / 11), 9), 60)));
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/* ---------- PowerPoint ---------- */

const SLIDE = { left: 0.5, width: 9, top: 1.25, bottom: 5.3 };
const LINE = 0.24;
const GAP = 0.08;
const CHARS_PER_LINE = 84;
const MAX_LINES = Math.floor((SLIDE.bottom - SLIDE.top - GAP) / LINE);
const MAX_SLIDES = 500;

/** Rough width in characters: Chinese, Japanese and Korean ones take the room of two. */
const visualLength = (text: string) => text.length + (text.match(/[\u1100-\u11ff\u2e80-\ud7ff\uf900-\ufaff\uff00-\uff60]/g)?.length ?? 0);
const linesFor = (text: string, perLine: number) =>
  text.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(visualLength(line) / perLine)), 0);

/** Cuts a paragraph too long for one slide into pieces that fit, between words where it can. */
function splitRuns(runs: Run[]): Run[][] {
  if (linesFor(plainText(runs), CHARS_PER_LINE) <= MAX_LINES) return [runs];
  const pieces: Run[][] = [[]];
  let used = 0;
  for (const run of runs) {
    for (const word of run.text.match(/\n|[^\s]{1,80}[^\S\n]*|[^\S\n]+/g) ?? []) {
      const cost = word === "\n" ? CHARS_PER_LINE : visualLength(word);
      if (used + cost > (MAX_LINES - 1) * CHARS_PER_LINE) {
        pieces.push([]);
        used = 0;
      }
      used += cost;
      const piece = pieces.at(-1)!;
      const last = piece.at(-1);
      if (last && last.bold === run.bold && last.italic === run.italic && last.href === run.href) last.text += word;
      else piece.push({ ...run, text: word });
    }
  }
  return pieces.filter((piece) => plainText(piece).trim());
}

async function writePptx(sections: Section[], name: string, style?: OutputStyle): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.title = name;
  const fontFace = style && FONTS[style.font].family;
  if (fontFace) pptx.theme = { headFontFace: fontFace, bodyFontFace: fontFace };
  const titleLook = style ? { fontFace, color: bare(style.headingColor) } : {};
  const textLook = style ? { fontFace, color: bare(style.textColor) } : {};
  /** pptxgenjs draws a cell's borders clockwise from the top. */
  const tableLine = { type: "solid" as const, pt: 0.75, color: style ? bare(style.borderColor) : "999999" };
  const noLine = { type: "none" as const };
  const tableBorder: PptxGenJS.TableProps["border"] =
    !style || style.borders === "all" ? tableLine : style.borders === "rows" ? [noLine, noLine, tableLine, noLine] : noLine;
  const cellLook = (isHeader: boolean, band: boolean): PptxGenJS.TableCellProps => {
    if (!style) return {};
    if (isHeader) return { fontFace, bold: true, color: bare(style.headerText), fill: { color: bare(style.headerFill) } };
    return { ...textLook, ...(band && style.banded && { fill: { color: bare(style.bandFill) } }) };
  };
  pptx.defineSlideMaster({
    title: "Text",
    ...(style && { background: { color: bare(style.background) } }),
    objects: [
      {
        placeholder: {
          options: { name: "title", type: "title", x: SLIDE.left, y: 0.35, w: SLIDE.width, h: 0.8, fontSize: 26, bold: true, align: "left", valign: "middle", margin: 0, ...titleLook },
          text: "",
        },
      },
    ],
  });
  let slides = 0;

  for (const section of sections) {
    let title = section.title;
    let slide: PptxGenJS.Slide | null = null;
    let y = SLIDE.top;
    let text: PptxGenJS.TextProps[] = [];
    let textTop = y;

    const endText = () => {
      if (text.length) {
        slide!.addText(text, {
          x: SLIDE.left, y: textTop, w: SLIDE.width, h: y - textTop, fontSize: 14, align: "left", valign: "top", margin: 0, ...textLook,
        });
      }
      text = [];
      textTop = y;
    };
    const startSlide = () => {
      if (slide) endText();
      if (++slides > MAX_SLIDES) {
        throw new ConversionError(`This file would need more than ${MAX_SLIDES} slides. Split it into smaller files first.`, 422);
      }
      slide = pptx.addSlide({ masterName: "Text" });
      y = textTop = title ? SLIDE.top : 0.4;
      if (title) {
        const long = visualLength(title);
        slide.addText(title, { placeholder: "title", fontSize: long > 100 ? 12 : long > 45 ? 18 : 26, ...titleLook });
      }
    };
    const room = (height: number) => {
      if (!slide || y + height > SLIDE.bottom) startSlide();
    };
    const addParagraph = (runs: Run[], options: PptxGenJS.TextPropsOptions = {}) => {
      for (const piece of splitRuns(runs)) {
        const height = linesFor(plainText(piece), CHARS_PER_LINE) * LINE + GAP;
        room(height);
        piece.forEach((run, i) =>
          text.push({
            text: run.text,
            options: {
              ...textLook,
              ...options,
              bold: run.bold,
              italic: run.italic,
              ...(run.href && { hyperlink: { url: run.href } }),
              breakLine: i === piece.length - 1,
            },
          })
        );
        y += height;
      }
    };

    if (title) startSlide();
    for (const block of section.blocks) {
      if (block.type === "heading") {
        title = plainText(block.runs).replace(/\n/g, " ");
        startSlide();
      } else if (block.type === "item") {
        addParagraph([{ text: `${"    ".repeat(block.depth)}${bullet(block, "•")}  ` }, ...block.runs]);
      } else if (block.type === "paragraph") {
        addParagraph(block.runs, block.pre ? { fontFace: "Courier New" } : {});
      } else {
        const columns = block.rows[0]!.length;
        const perLine = Math.floor((SLIDE.width / columns - 0.2) * 12);
        const heights = block.rows.map((row) => Math.max(...row.map((cell) => linesFor(cell, perLine))) * 0.2 + 0.12);
        // Too wide or too tall for a slide to hold as a grid.
        if (columns > 8 || heights.some((h) => h > (SLIDE.bottom - SLIDE.top) / 2)) {
          for (const row of block.rows) addParagraph([{ text: row.map((cell) => cell.replace(/\n/g, " ")).join("  |  ") }]);
          continue;
        }
        let rows: string[][] = [];
        const endTable = () => {
          if (!rows.length) return;
          slide!.addTable(
            rows.map((row, i) => {
              const r = done + i;
              const isHeader = block.header && r === 0;
              return row.map((cell) => ({ text: cell, options: cellLook(isHeader, (r - (block.header ? 1 : 0)) % 2 === 1) }));
            }),
            {
              x: SLIDE.left, y: textTop, w: SLIDE.width, fontSize: 12, valign: "middle", margin: [0.04, 0.08, 0.04, 0.08],
              border: tableBorder, rowH: heights.slice(done, done + rows.length),
            }
          );
          done += rows.length;
          rows = [];
          textTop = y;
        };
        let done = 0;
        if (slide) endText();
        block.rows.forEach((row, r) => {
          if (!slide || y + heights[r]! > SLIDE.bottom) {
            endTable();
            startSlide();
          }
          rows.push(row);
          y += heights[r]!;
        });
        endTable();
        y = textTop = y + 0.15;
      }
    }
    if (slide) endText();
  }
  return (await pptx.write({ outputType: "nodebuffer", compression: true })) as Buffer;
}

/**
 * `name` is the original filename without its extension, for formats that carry
 * a title. Without a `style` the output is plain; text and Markdown have none to apply.
 */
export const WRITERS: Record<string, (sections: Section[], name: string, style?: OutputStyle) => Buffer | Promise<Buffer>> = {
  txt: writeTxt,
  md: writeMd,
  html: writeHtml,
  epub: writeEpub,
  docx: writeDocx,
  xlsx: writeXlsx,
  pptx: writePptx,
  pdf: (sections, name, style = DEFAULT_STYLE) => writePdf(sections, name, style),
};
