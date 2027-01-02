import {
  AlignmentType,
  Bookmark,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  InternalHyperlink,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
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
import { type Align, type Block, type ImageFile, type Run, type Section, plainText, runsOf } from "./document";
import { buildEpubBuffer, type EpubChapter } from "./epub";
import { ConversionError } from "./errors";
import type { ReadyExtras } from "./extras";
import { escapeHtml } from "./html";
import { isBlank } from "./applyEdits";
import { sameLook } from "../runs";
import { writePdf } from "./pdfWriter";
import {
  FONTS,
  HEADING_SCALE,
  LINE_HEIGHT,
  MARGIN_POINTS,
  PAGE_POINTS,
  PLAIN_STYLE,
  SLIDE_POINTS,
  bare,
  headingLook,
  plainStyle,
  styleToCss,
  type OutputStyle,
} from "./style";

const bullet = (block: Extract<Block, { type: "item" }>, mark = "-", boxes: [string, string] = ["☐", "☑"]) =>
  block.checked !== undefined ? boxes[block.checked ? 1 : 0] : block.ordered ? `${block.index}.` : mark;
const BOXES: [string, string] = ["[ ]", "[x]"];
const base64 = (file: ImageFile) => `data:image/${file.format === "png" ? "png" : "jpeg"};base64,${Buffer.from(file.data).toString("base64")}`;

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
  const text = joinBlocks(flow(sections).filter((b) => b.type !== "break"), (block) => {
    if (block.type === "table") return tableToText(block.rows);
    if (block.type === "rule") return "-".repeat(40);
    const body = plainText(runsOf(block));
    return block.type === "item" ? `${"  ".repeat(block.depth)}${bullet(block, "-", BOXES)} ${body}` : body;
  });
  return Buffer.from(text, "utf-8");
}

/* ---------- Markdown ---------- */

const escapeMarkdown = (text: string) =>
  text.replace(/([\\`*[\]<]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}]))/gu, "\\$1").replace(/&(?=#?\w+;)/g, "\\&");
/** Marks that only mean something at the start of a line. */
const escapeLineStart = (line: string) => line.replace(/^(#{1,6} |[-+] |>|=+$|-+$|~{3})/, "\\$1").replace(/^(\d+)([.)] )/, "$1\\$2");

function runToMarkdown({ text, bold, italic, strike, href }: Run): string {
  const mark = `${strike ? "~~" : ""}${bold ? "**" : ""}${italic ? "*" : ""}`;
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
  const markdown = joinBlocks(flow(sections).filter((b) => b.type !== "break" && !isBlank(b)), (block) => {
    switch (block.type) {
      case "heading":
        return `${"#".repeat(block.level)} ${block.runs.map(runToMarkdown).join("").replace(/\n/g, " ")}`;
      case "item": {
        const indent = "    ".repeat(block.depth);
        return `${indent}${block.checked === undefined ? bullet(block) : `- ${BOXES[block.checked ? 1 : 0]}`} ${runsToMarkdown(block.runs, `${indent}    `)}`;
      }
      case "table": {
        const [head, ...rest] = block.rows.map(
          (row) => `| ${row.map((cell) => escapeMarkdown(cell).replace(/\|/g, "\\|").replace(/\n/g, "<br>")).join(" | ")} |`
        );
        return [head, `| ${block.rows[0]!.map(() => "---").join(" | ")} |`, ...rest].join("\n");
      }
      case "paragraph": {
        if (block.quote) return runsToMarkdown(block.runs).split("\n").map((line) => `> ${line}`).join("\n");
        if (!block.pre) return runsToMarkdown(block.runs);
        const code = plainText(block.runs);
        const fence = "`".repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
        return `${fence}\n${code}\n${fence}`;
      }
      case "rule":
        return "---";
      case "image":
      case "break":
        return runsToMarkdown(runsOf(block));
    }
  });
  return Buffer.from(markdown, "utf-8");
}

/* ---------- HTML and EPUB ---------- */

function runsToHtml(runs: Run[]): string {
  return runs
    .map(({ text, bold, italic, underline, strike, color, highlight, font, size, href }) => {
      let html = escapeHtml(text).replace(/\n/g, "<br/>");
      if (italic) html = `<em>${html}</em>`;
      if (bold) html = `<strong>${html}</strong>`;
      if (strike) html = `<s>${html}</s>`;
      if (underline) html = `<u>${html}</u>`;
      const css = [color && `color: ${color}`, highlight && `background-color: ${highlight}`, font && `font-family: ${FONTS[font].css}`, size && `font-size: ${size}em`].filter(Boolean).join("; ");
      if (css) html = `<span style="${css}">${html}</span>`;
      return href ? `<a href="${escapeHtml(href)}">${html}</a>` : html;
    })
    .join("");
}

/** Well-formed as XHTML too, which EPUB requires. */
function blocksToHtml(blocks: Block[], { src = base64, idFor }: { src?: (file: ImageFile) => string; /** Names headings so a list of contents can lead to them. */ idFor?: (heading: Block) => string } = {}): string {
  const aligned = (align?: Align) => (align && align !== "left" ? ` style="text-align: ${align}"` : "");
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
      html += `<li${block.checked === undefined ? "" : ' style="list-style: none"'}>${block.checked === undefined ? "" : `${bullet(block)} `}${runsToHtml(block.runs)}`;
      continue;
    }
    closeTo(0);
    if (block.type === "heading") html += `<h${block.level}${idFor ? ` id="${idFor(block)}"` : ""}${aligned(block.align)}>${runsToHtml(block.runs)}</h${block.level}>\n`;
    else if (block.type === "table") {
      const rows = block.rows.map((row, i) => {
        const tag = block.header && i === 0 ? "th" : "td";
        return `<tr>${row.map((cell) => `<${tag}>${escapeHtml(cell).replace(/\n/g, "<br/>")}</${tag}>`).join("")}</tr>`;
      });
      html += `<table>\n${rows.join("\n")}\n</table>\n`;
    } else if (block.type === "image") {
      const margin = { left: "0 auto 0 0", center: "0 auto", right: "0 0 0 auto" }[block.align];
      html += `<figure style="margin: 1em 0; text-align: ${block.align}"><img src="${src(block.file)}" alt="${escapeHtml(block.alt || block.caption)}" style="display: block; width: ${block.width}%; height: auto; margin: ${margin}"/>${
        block.caption ? `<figcaption style="font-style: italic; font-size: 0.9em; margin-top: 0.4em">${escapeHtml(block.caption).replace(/\n/g, "<br/>")}</figcaption>` : ""
      }</figure>\n`;
    } else if (block.type === "rule") html += "<hr/>\n";
    else if (block.type === "break") html += '<div style="break-before: page"></div>\n';
    else if (block.quote) html += `<blockquote${aligned(block.align)}><p>${runsToHtml(block.runs)}</p></blockquote>\n`;
    else if (block.pre) html += `<pre>${escapeHtml(plainText(block.runs))}</pre>\n`;
    else html += `<p${aligned(block.align)}>${runsToHtml(block.runs) || "<br/>"}</p>\n`;
  }
  closeTo(0);
  return html;
}

const PLAIN_CSS = `body { font-family: ${FONTS[plainStyle("html").font].css} } table { border-collapse: collapse } td, th { border: 1px solid #999; padding: 4px 8px; text-align: left }`;

function writeHtml(sections: Section[], name: string, style?: OutputStyle, { cover, contents }: ReadyExtras = {}): Buffer {
  const blocks = flow(sections);
  const headings = blocks.filter((b) => b.type === "heading");
  const idFor = (heading: Block) => `part-${headings.indexOf(heading as (typeof headings)[number]) + 1}`;
  const line = (text: string, css: string) => (text ? `<p style="margin: 0.3em 0; ${css}">${escapeHtml(text)}</p>\n` : "");
  const top = cover
    ? `<header style="padding: 4rem 0 3rem">\n${cover.title ? `<h1 style="font-size: 2.6em; margin: 0">${escapeHtml(cover.title)}</h1>\n` : ""}${line(cover.subtitle, "font-size: 1.3em")}${line(cover.author, "font-weight: bold; margin-top: 1.5em")}${line(cover.date, "")}</header>\n`
    : "";
  const list =
    contents && headings.length
      ? `<nav aria-label="Contents">\n<h2>Contents</h2>\n<ul style="list-style: none; padding: 0">\n${headings
          .map((h) => `<li style="margin: 0.3em 0 0.3em ${(h.level - 1) * 1.2}em"><a href="#${idFor(h)}">${escapeHtml(plainText(h.runs))}</a></li>`)
          .join("\n")}\n</ul>\n</nav>\n`
      : "";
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
${top}${list}${blocksToHtml(blocks, list ? { idFor } : {})}</body>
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
  const images: ImageFile[] = [];
  const src = (file: ImageFile) => {
    if (!images.includes(file)) images.push(file);
    return `image${images.indexOf(file) + 1}.${file.format}`;
  };
  return buildEpubBuffer(
    chapters.map(({ title, blocks }, i): EpubChapter => ({ title: title || `Chapter ${i + 1}`, body: blocksToHtml(blocks, { src }) })),
    name,
    style && styleToCss(style, "epub"),
    images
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

/** Shares the page between columns by how much they hold. Not every viewer works this out itself. */
function columnWidths(rows: string[][], page: number): number[] {
  const weights = rows[0]!.map((_, c) => rows.reduce((max, row) => Math.max(max, Math.min(row[c]!.length, 40)), 6));
  const total = weights.reduce((sum, w) => sum + w, 0);
  return weights.map((w) => Math.floor((w / total) * page));
}

/** `base` is the size of the text around it in points, for runs that are larger or smaller. */
function wordRuns(runs: Run[], base: number, font?: string) {
  return runs.map(({ text, bold, italic, underline, strike, color, highlight, font: own, size, href }) => {
    const pieces = text.split("\n").map(
      (piece, i) =>
        new TextRun({
          text: piece, bold, italics: italic, strike, font: font ?? (own && FONTS[own].family),
          underline: underline ? {} : undefined,
          color: color && bare(color),
          shading: highlight ? { type: ShadingType.CLEAR, color: "auto", fill: bare(highlight) } : undefined,
          size: size && Math.round(base * size * 2),
          break: i > 0 ? 1 : undefined,
          style: href ? "Hyperlink" : undefined,
        })
    );
    return href ? [new ExternalHyperlink({ link: href, children: pieces })] : pieces;
  }).flat();
}

const WORD_ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT };

function wordImage(file: ImageFile, alt: string, width: number, height: number) {
  return new ImageRun({ type: file.format, data: Buffer.from(file.data), transformation: { width: Math.round(width), height: Math.round(height) }, altText: { name: alt || "Picture", title: alt, description: alt } });
}

/** Document-wide fonts, colors and page setup. Sizes are in half points, lengths in twentieths of a point. */
function wordSetup(chosen?: OutputStyle) {
  const style = chosen ?? plainStyle("docx");
  const font = FONTS[style.font].family;
  const [width, height] = PAGE_POINTS[style.pageSize].map((points) => points * 20) as [number, number];
  // An inch on every side is what Word starts with.
  const margin = chosen ? MARGIN_POINTS[style.margins] * 20 : 1440;
  const body = { font, size: style.fontSize * 2, color: bare(style.textColor) };
  const heading = (level: number) => {
    const look = headingLook("docx", chosen, level);
    return {
      run: { font: FONTS[look.font].family, bold: look.bold, color: bare(style.headingColor), size: Math.round(look.points * 2) },
      paragraph: { spacing: { before: 240, after: 100 } },
    };
  };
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

/** The page on its side, and what repeats at its top and bottom. */
function wordPage(extras: ReadyExtras, page: ReturnType<typeof wordSetup>["page"]) {
  const { landscape, header, footer, logo, cover, pageNumbers = "none" } = extras;
  const { size } = page;
  const top: (TextRun | ImageRun)[] = header ? [new TextRun({ text: header, size: 17 })] : [];
  const line = (children: (TextRun | ImageRun)[], align: Align) => new Paragraph({ alignment: WORD_ALIGN[align], children });
  const picture = logo && Math.min(120 / logo.width, 32 / logo.height);
  const number = new TextRun({ size: 17, children: [PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES] });
  return {
    properties: {
      // Word leaves the first page's header and footer empty.
      titlePage: !!cover,
      page: { ...page, size: { ...size, orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT } },
    },
    headers: { default: new Header({ children: [...(logo ? [line([wordImage(logo, "Logo", logo.width * picture!, logo.height * picture!)], "right")] : []), ...(top.length ? [line(top, "left")] : [])] }) },
    footers: { default: new Footer({ children: [...(footer ? [line([new TextRun({ text: footer, size: 17 })], "left")] : []), ...(pageNumbers === "none" ? [] : [line([number], pageNumbers)])] }) },
  };
}

function writeDocx(sections: Section[], name: string, style?: OutputStyle, extras: ReadyExtras = {}): Promise<Buffer> {
  const setup = wordSetup(style);
  const { cover, contents, landscape } = extras;
  const isPlain = !Object.values(extras).some(Boolean);
  const textWidth = setup.textWidth + (landscape ? setup.page.size.height - setup.page.size.width : 0);
  const pageHeight = landscape ? setup.page.size.width : setup.page.size.height;
  const baseSize = (style ?? plainStyle("docx")).fontSize;
  const headings: { level: number; text: string }[] = [];
  const headingRuns = (level: number, runs: Run[]) => {
    const inside = wordRuns(runs, headingLook("docx", style, level).points);
    if (!contents) return inside;
    headings.push({ level, text: plainText(runs).replace(/\s+/g, " ") });
    return [new Bookmark({ id: `part${headings.length}`, children: inside })];
  };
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
      ? [new Paragraph({ heading: HEADINGS[0], pageBreakBefore: s > 0, children: headingRuns(1, [{ text: title }]) })]
      : [];
    return [
      ...titled,
      ...blocks.flatMap((block): (Paragraph | Table)[] => {
        switch (block.type) {
          case "heading":
            return [new Paragraph({ heading: HEADINGS[block.level - 1], alignment: block.align && WORD_ALIGN[block.align], children: headingRuns(block.level, block.runs) })];
          case "item":
            return [
              block.ordered || block.checked !== undefined
                ? new Paragraph({
                    indent: { left: 720 * (block.depth + 1), hanging: 360 },
                    children: [new TextRun(`${bullet(block)} `), ...wordRuns(block.runs, baseSize)],
                  })
                : new Paragraph({ bullet: { level: Math.min(block.depth, 8) }, children: wordRuns(block.runs, baseSize) }),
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
            return [
              new Paragraph({
                spacing: { after: 120 },
                alignment: block.align && WORD_ALIGN[block.align],
                ...(block.quote && { indent: { left: 360 }, border: { left: { style: BorderStyle.SINGLE, size: 18, space: 10, color: border.color } } }),
                children: wordRuns(block.runs, baseSize, block.pre ? "Courier New" : undefined),
              }),
            ];
          case "image": {
            const { file, alt, caption } = block;
            // Pictures are measured in 96ths of an inch, and have to leave room for their caption.
            const scale = Math.min(((textWidth / 15) * block.width) / 100 / file.width, (pageHeight / 15) * 0.7 / file.height);
            const alignment = WORD_ALIGN[block.align];
            return [
              new Paragraph({ alignment, keepNext: !!caption, spacing: { after: caption ? 60 : 160 }, children: [wordImage(file, alt || caption, file.width * scale, file.height * scale)] }),
              ...(caption ? [new Paragraph({ alignment, spacing: { after: 160 }, children: wordRuns([{ text: caption, italic: true, size: 0.9 }], baseSize) })] : []),
            ];
          }
          case "rule":
            return [new Paragraph({ spacing: { after: 160 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, space: 1, color: border.color } } })];
          case "break":
            return [new Paragraph({ children: [new PageBreak()] })];
        }
      }),
    ];
  });
  if (isPlain) return Packer.toBuffer(new Document({ title: name, styles: setup.styles, sections: [{ properties: { page: setup.page }, children }] }));
  const front: Paragraph[] = [];
  const endPage = () => front.push(new Paragraph({ children: [new PageBreak()] }));
  if (cover) {
    const write = (text: string, size: number, bold = false, before = 0) => {
      if (text) front.push(new Paragraph({ spacing: { before, after: 160 }, children: [new TextRun({ text, bold, size: Math.round(baseSize * size * 2), color: style && size > 2 ? bare(style.headingColor) : undefined })] }));
    };
    write(cover.title, 3, true, 3600);
    write(cover.subtitle, 1.5);
    write(cover.author, 1.15, true, 600);
    write(cover.date, 1);
    endPage();
  }
  if (contents && headings.length) {
    // Written out instead of left for Word to fill in, which it only does after asking.
    front.push(new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: "Contents", bold: true, size: Math.round(baseSize * HEADING_SCALE[0]! * 2), color: style && bare(style.headingColor) })] }));
    headings.forEach(({ level, text }, i) =>
      front.push(new Paragraph({ indent: { left: (level - 1) * 360 }, spacing: { after: 80 }, children: [new InternalHyperlink({ anchor: `part${i + 1}`, children: [new TextRun({ text, style: "Hyperlink" })] })] }))
    );
    endPage();
  }
  return Packer.toBuffer(new Document({ title: name, styles: setup.styles, sections: [{ ...wordPage(extras, setup.page), children: [...front, ...children] }] }));
}

/* ---------- Excel ---------- */

const MAX_CELL_TEXT = 32_767;
const MAX_SHEET_ROWS = 1_048_576;
/** In characters. Longer text wraps instead of being cut off by the next column. */
const MAX_COLUMN = 60;
/** For a sheet that only holds text, which reads best as one wide column. */
const TEXT_COLUMN = 100;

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
        ...((inTable || wrapText) && { alignment: { vertical: "top" as const, wrapText } }),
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
  const plain = plainStyle("xlsx");
  const plainFont = { name: FONTS[plain.font].family, size: plain.fontSize };
  const plainBold = { ...plainFont, bold: true };

  for (const { title, blocks } of sections) {
    const sheet = workbook.addWorksheet(nameSheet(title ?? "Sheet1"));
    const widths: number[] = [];
    const hasTable = blocks.some((b) => b.type === "table");
    let longest = 0;
    const addRow = (cells: string[], bold = false, kind: RowKind = "text") => {
      if (sheet.rowCount >= MAX_SHEET_ROWS) throw new ConversionError("This file has more rows than an Excel sheet can hold.", 422);
      const row = sheet.addRow(cells.map((cell) => (isNumber(cell) ? Number(cell) : cell.slice(0, MAX_CELL_TEXT))));
      const wrap = cells.length > 1 ? cells.some((cell) => cell.includes("\n") || cell.length > MAX_COLUMN - 2) : !hasTable && cells[0]!.length > TEXT_COLUMN - 2;
      // Shows 1.50 as it was written, not as 1.5.
      const numFmt = (cell: string) => (isNumber(cell) && cell.includes(".") ? `0.${"0".repeat(cell.split(".")[1]!.length)}` : undefined);
      if (look) cells.forEach((cell, c) => (row.getCell(c + 1).style = look(kind, wrap, numFmt(cell))));
      else {
        cells.forEach((cell, c) => {
          const format = numFmt(cell);
          if (format) row.getCell(c + 1).numFmt = format;
        });
        row.font = bold ? plainBold : plainFont;
      }
      if (cells.length > 1) {
        cells.forEach((cell, c) => (widths[c] = Math.max(widths[c] ?? 0, ...cell.split("\n").map((l) => l.length))));
      } else longest = Math.max(longest, cells[0]!.length);
      if (wrap && !look) row.alignment = { wrapText: true, vertical: "top" };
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
        if (block.type === "break" || block.type === "rule") continue;
        const lead = block.type === "item" ? `${"  ".repeat(block.depth)}${bullet(block, "•")} ` : "";
        for (const line of (lead + plainText(runsOf(block))).split("\n")) if (line.trim()) addRow([line], block.type === "heading", block.type === "heading" ? "heading" : "text");
      }
    }
    widths.forEach((width, c) => (sheet.getColumn(c + 1).width = Math.min(Math.max((width + (style?.filters ? 4 : 2)) * ((style?.fontSize ?? 11) / 11), 9), MAX_COLUMN)));
    if (!hasTable && longest) sheet.getColumn(1).width = Math.min(Math.max(longest + 2, 9), TEXT_COLUMN);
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
/** `scale` is how much larger than usual its text is. */
function splitRuns(runs: Run[], scale = 1): Run[][] {
  const perLine = Math.max(1, Math.floor(CHARS_PER_LINE / scale));
  const maxLines = Math.max(2, Math.floor(MAX_LINES / scale));
  if (linesFor(plainText(runs), perLine) <= maxLines) return [runs];
  const pieces: Run[][] = [[]];
  let used = 0;
  for (const run of runs) {
    for (const word of run.text.match(/\n|[^\s]{1,80}[^\S\n]*|[^\S\n]+/g) ?? []) {
      const cost = word === "\n" ? perLine : visualLength(word);
      if (used + cost > (maxLines - 1) * perLine) {
        pieces.push([]);
        used = 0;
      }
      used += cost;
      const piece = pieces.at(-1)!;
      const last = piece.at(-1);
      if (last && sameLook(last, run)) last.text += word;
      else piece.push({ ...run, text: word });
    }
  }
  return pieces.filter((piece) => plainText(piece).trim());
}

async function writePptx(sections: Section[], name: string, style?: OutputStyle, extras: ReadyExtras = {}): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.title = name;
  const fontFace = style && FONTS[style.font].family;
  const head = headingLook("pptx", style, 1);
  const headFontFace = FONTS[head.font].family;
  pptx.theme = { headFontFace, bodyFontFace: FONTS[(style ?? plainStyle("pptx")).font].family };
  const titleLook = { fontFace: headFontFace, bold: head.bold, ...(style && { color: bare(style.headingColor) }) };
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
  const background = style && { background: { color: bare(style.background) } };
  const { cover, footer, logo, pageNumbers = "none" } = extras;
  const logoScale = logo && Math.min(1.3 / logo.width, 0.4 / logo.height);
  const foot = { y: 5.32, h: 0.25, fontSize: 9, margin: 0, ...textLook };
  pptx.defineSlideMaster({
    title: "Text",
    ...background,
    ...(pageNumbers !== "none" && { slideNumber: { x: { left: SLIDE.left, center: 4.5, right: 8.5 }[pageNumbers], w: 1, align: pageNumbers, ...foot } }),
    objects: [
      ...(logo ? [{ image: { data: base64(logo), x: 9.8 - logo.width * logoScale!, y: 0.12, w: logo.width * logoScale!, h: logo.height * logoScale! } }] : []),
      ...(footer ? [{ text: { text: footer, options: { x: pageNumbers === "left" ? 4.5 : SLIDE.left, w: 5, align: pageNumbers === "left" ? ("right" as const) : ("left" as const), ...foot } } }] : []),
      {
        placeholder: {
          options: { name: "title", type: "title", x: SLIDE.left, y: 0.35, w: SLIDE.width, h: 0.8, fontSize: head.points, align: "left", valign: "middle", margin: 0, ...titleLook },
          text: "",
        },
      },
    ],
  });
  let slides = 0;
  if (cover) {
    pptx.defineSlideMaster({ title: "Cover", ...background });
    const slide = pptx.addSlide({ masterName: "Cover" });
    slides++;
    const write = (text: string, y: number, h: number, fontSize: number, look: PptxGenJS.TextPropsOptions, bold = false) =>
      text && slide.addText(text, { x: 0.8, y, w: 8.4, h, fontSize, margin: 0, valign: "top", fit: "shrink", ...look, bold });
    if (logo) slide.addImage({ data: base64(logo), x: 0.8, y: 0.5, w: logo.width * logoScale! * 1.5, h: logo.height * logoScale! * 1.5 });
    write(cover.title, 1.6, 1.3, visualLength(cover.title) > 50 ? 28 : 40, { ...titleLook, valign: "bottom" }, true);
    write(cover.subtitle, 3.1, 0.7, 20, textLook);
    write(cover.author, 4.1, 0.35, 14, textLook, true);
    write(cover.date, 4.5, 0.35, 12, textLook);
  }

  for (const section of sections) {
    let title = section.title;
    let slide: PptxGenJS.Slide | null = null;
    let y = SLIDE.top;
    let text: PptxGenJS.TextProps[] = [];
    let textTop = y;

    const endText = () => {
      if (text.length) {
        slide!.addText(text, {
          x: SLIDE.left, y: textTop, w: SLIDE.width, h: y - textTop, fontSize: SLIDE_POINTS.text, align: "left", valign: "top", margin: 0, ...textLook,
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
        slide.addText(title, { placeholder: "title", fontSize: long > 100 ? 12 : long > 45 ? 18 : head.points, ...titleLook });
      }
    };
    const room = (height: number) => {
      if (!slide || y + height > SLIDE.bottom) startSlide();
    };
    const addParagraph = (runs: Run[], options: PptxGenJS.TextPropsOptions = {}) => {
      const scale = Math.max(1, ...runs.map((run) => run.size ?? 1));
      for (const piece of splitRuns(runs, scale)) {
        const largest = Math.max(1, ...piece.map((run) => run.size ?? 1));
        const height = linesFor(plainText(piece), CHARS_PER_LINE / largest) * LINE * largest + GAP;
        room(height);
        if (!piece.length) text.push({ text: "", options: { ...textLook, breakLine: true } });
        piece.forEach((run, i) =>
          text.push({
            text: run.text,
            options: {
              ...textLook,
              ...options,
              bold: run.bold,
              italic: run.italic ?? options.italic,
              ...(run.underline && { underline: { style: "sng" as const } }),
              ...(run.strike && { strike: "sngStrike" as const }),
              ...(run.color && { color: bare(run.color) }),
              ...(run.highlight && { highlight: bare(run.highlight) }),
              ...(run.font && { fontFace: FONTS[run.font].family }),
              ...(run.size && { fontSize: Math.round(SLIDE_POINTS.text * run.size) }),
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
        addParagraph(block.runs, { ...(block.pre && { fontFace: "Courier New" }), ...(block.align && { align: block.align }), ...(block.quote && { italic: true, indentLevel: 1 }) });
      } else if (block.type === "break") {
        title = undefined;
        startSlide();
      } else if (block.type === "rule") {
        room(0.2);
        endText();
        slide!.addShape("line", { x: SLIDE.left, y: y + 0.08, w: SLIDE.width, h: 0, line: { color: tableLine.color, width: 1 } });
        y = textTop = y + 0.2;
      } else if (block.type === "image") {
        const { file, align, alt, caption } = block;
        const under = caption ? 0.3 : 0;
        const scale = Math.min((SLIDE.width * block.width) / 100 / file.width, (SLIDE.bottom - SLIDE.top - under - 0.1) / file.height);
        const [w, h] = [file.width * scale, file.height * scale];
        room(h + under + 0.1);
        endText();
        slide!.addImage({ data: base64(file), x: SLIDE.left + { left: 0, center: 0.5, right: 1 }[align] * (SLIDE.width - w), y, w, h, altText: alt || caption });
        if (caption) slide!.addText(caption, { x: SLIDE.left, y: y + h + 0.03, w: SLIDE.width, h: 0.25, fontSize: 11, italic: true, align, margin: 0, ...textLook });
        y = textTop = y + h + under + 0.1;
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
export const WRITERS: Record<string, (sections: Section[], name: string, style?: OutputStyle, extras?: ReadyExtras) => Buffer | Promise<Buffer>> = {
  txt: writeTxt,
  md: writeMd,
  html: writeHtml,
  epub: writeEpub,
  docx: writeDocx,
  xlsx: writeXlsx,
  pptx: writePptx,
  pdf: (sections, name, style = PLAIN_STYLE, extras) => writePdf(sections, name, style, extras),
};
