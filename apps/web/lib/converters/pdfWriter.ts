import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { type Block, type Run, type Section, plainText } from "./document";
import { toEncodable } from "./pdf";
import { HEADING_SCALE, LINE_HEIGHT, MARGIN_POINTS, PAGE_POINTS, toPdfFont, type OutputStyle } from "./style";

const FACES = {
  arial: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  times: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  courier: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};

const CELL_PAD = 5;
/** Narrower than this and a column holds a few letters a line. */
const MIN_COLUMN = 34;

interface Piece {
  text: string;
  font: PDFFont;
  width: number;
}
type Line = Piece[];

function color(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export async function writePdf(sections: Section[], name: string, style: OutputStyle): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.setTitle(name);
  const faces = await Promise.all(FACES[toPdfFont(style.font) as keyof typeof FACES].map((face) => doc.embedFont(face)));
  const mono = await doc.embedFont(StandardFonts.Courier);
  const supported = new Set(faces[0]!.getCharacterSet());
  const faceFor = (bold?: boolean, italic?: boolean) => faces[(bold ? 1 : 0) + (italic ? 2 : 0)]!;

  const [pageWidth, pageHeight] = PAGE_POINTS[style.pageSize];
  const margin = MARGIN_POINTS[style.margins];
  const contentWidth = pageWidth - margin * 2;
  const top = pageHeight - margin;
  const leading = LINE_HEIGHT[style.spacing];
  const colors = {
    text: color(style.textColor),
    heading: color(style.headingColor),
    headerFill: color(style.headerFill),
    headerText: color(style.headerText),
    band: color(style.bandFill),
    border: color(style.borderColor),
  };

  let page: PDFPage = doc.addPage([pageWidth, pageHeight]);
  let y = top;
  const newPage = () => {
    page = doc.addPage([pageWidth, pageHeight]);
    y = top;
  };
  /** Starts a page unless `height` fits on this one, or this one is empty anyway. */
  const room = (height: number) => {
    if (y - height < margin && y < top) newPage();
  };

  /** Breaks runs into lines no wider than `width`, inside a word only when the word alone is too wide. */
  function layout(runs: Run[], size: number, width: number, { bold = false, pre = false } = {}): Line[] {
    const lines: Line[] = [[]];
    let used = 0;
    const put = (text: string, font: PDFFont, w: number) => {
      const line = lines.at(-1)!;
      const last = line.at(-1);
      if (last?.font === font) {
        last.text += text;
        last.width += w;
      } else line.push({ text, font, width: w });
      used += w;
    };
    const wrap = () => {
      lines.push([]);
      used = 0;
    };
    for (const run of runs) {
      const font = pre ? mono : faceFor(bold || run.bold, run.italic);
      run.text.split("\n").forEach((part, i) => {
        if (i > 0) wrap();
        for (const token of toEncodable(part, supported).match(/\s+|\S+/g) ?? []) {
          const blank = !token.trim();
          const w = font.widthOfTextAtSize(token, size);
          if (used + w <= width) {
            if (!blank || used > 0 || pre) put(token, font, w);
            continue;
          }
          if (blank) continue;
          if (used > 0) wrap();
          if (w <= width) {
            put(token, font, w);
            continue;
          }
          for (const char of token) {
            const cw = font.widthOfTextAtSize(char, size);
            if (used > 0 && used + cw > width) wrap();
            put(char, font, cw);
          }
        }
      });
    }
    return lines;
  }

  function drawLine(line: Line, x: number, baseline: number, size: number, fill: ReturnType<typeof rgb>) {
    for (const piece of line) {
      if (piece.text.trim()) page.drawText(piece.text, { x, y: baseline, size, font: piece.font, color: fill });
      x += piece.width;
    }
  }

  function drawText(lines: Line[], size: number, fill: ReturnType<typeof rgb>, indent = 0) {
    for (const line of lines) {
      room(size * leading);
      drawLine(line, margin + indent, y - size, size, fill);
      y -= size * leading;
    }
  }

  function drawHeading(level: number, runs: Run[]) {
    const size = style.fontSize * HEADING_SCALE[level - 1]!;
    const lines = layout(runs, size, contentWidth, { bold: true });
    if (y < top) y -= size * 0.6;
    // A heading alone at the foot of a page belongs with what follows it.
    room(Math.min(lines.length * size * leading + style.fontSize * leading * 2, top - margin));
    drawText(lines, size, colors.heading);
    y -= size * 0.3;
  }

  function drawTable({ rows, header }: Extract<Block, { type: "table" }>) {
    const size = Math.max(6, style.fontSize - 1);
    const weights = rows[0]!.map((_, c) => rows.reduce((max, row) => Math.max(max, Math.min(row[c]!.length, 40)), 5));
    const total = weights.reduce((sum, w) => sum + w, 0);
    const shared = weights.length * MIN_COLUMN;
    if (shared > contentWidth) {
      // Too many columns for the page, so each row reads as a line instead.
      rows.forEach((row, r) => {
        drawText(layout([{ text: row.map((cell) => cell.replace(/\n/g, " ")).join("  |  ") }], size, contentWidth, { bold: header && r === 0 }), size, colors.text);
      });
      y -= size;
      return;
    }
    const widths = weights.map((w) => MIN_COLUMN + (w / total) * (contentWidth - shared));
    const lineHeight = size * 1.3;
    const measure = (row: string[], bold: boolean) => row.map((cell, c) => layout([{ text: cell }], size, widths[c]! - CELL_PAD * 2, { bold }));
    const heightOf = (cells: Line[][]) => Math.max(...cells.map((lines) => lines.length)) * lineHeight + CELL_PAD * 2;

    const drawRow = (cells: Line[][], height: number, isHeader: boolean, band: boolean) => {
      const bottom = y - height;
      const fill = isHeader ? colors.headerFill : band && style.banded ? colors.band : null;
      if (fill) page.drawRectangle({ x: margin, y: bottom, width: contentWidth, height, color: fill });
      let x = margin;
      cells.forEach((lines, c) => {
        if (style.borders === "all") {
          page.drawRectangle({ x, y: bottom, width: widths[c]!, height, borderColor: colors.border, borderWidth: 0.5 });
        }
        lines.forEach((line, i) =>
          drawLine(line, x + CELL_PAD, y - CELL_PAD - size - i * lineHeight + size * 0.1, size, isHeader ? colors.headerText : colors.text)
        );
        x += widths[c]!;
      });
      if (style.borders === "rows") {
        page.drawLine({ start: { x: margin, y: bottom }, end: { x: margin + contentWidth, y: bottom }, thickness: 0.5, color: colors.border });
      }
      y = bottom;
    };

    const head = header ? measure(rows[0]!, true) : null;
    const headHeight = head ? heightOf(head) : 0;
    const pageRoom = top - margin;
    const repeat = head !== null && headHeight < pageRoom / 3;
    const maxLines = Math.max(1, Math.floor((pageRoom - (repeat ? headHeight : 0) - CELL_PAD * 2) / lineHeight));

    rows.forEach((row, r) => {
      const isHeader = header && r === 0;
      const cells = isHeader ? head! : measure(row, false);
      const count = Math.max(...cells.map((lines) => lines.length));
      // A row taller than a page carries on over the next one.
      for (let from = 0; from < count; from += maxLines) {
        const part = count > maxLines ? cells.map((lines) => lines.slice(from, from + maxLines)) : cells;
        const height = Math.max(...part.map((lines) => lines.length)) * lineHeight + CELL_PAD * 2;
        const needed = height + (isHeader && rows.length > 1 ? lineHeight + CELL_PAD * 2 : 0);
        if (y - needed < margin - 0.01 && y < top) {
          newPage();
          if (repeat && !isHeader) drawRow(head!, headHeight, true, false);
        }
        drawRow(part, height, isHeader, (r - (header ? 1 : 0)) % 2 === 1);
      }
    });
    y -= style.fontSize;
  }

  sections.forEach(({ title, blocks }, s) => {
    if (title) {
      if (s > 0 && y < top) newPage();
      drawHeading(1, [{ text: title }]);
    }
    for (const block of blocks) {
      if (block.type === "heading") drawHeading(block.level, block.runs);
      else if (block.type === "table") drawTable(block);
      else if (block.type === "item") {
        const indent = 16 * (block.depth + 1);
        const lines = layout(block.runs, style.fontSize, contentWidth - indent);
        const mark = block.ordered ? `${block.index}.` : "•";
        const font = faceFor();
        const markWidth = font.widthOfTextAtSize(mark, style.fontSize);
        room(style.fontSize * leading);
        drawLine([{ text: mark, font, width: markWidth }], margin + indent - markWidth - 5, y - style.fontSize, style.fontSize, colors.text);
        drawText(lines, style.fontSize, colors.text, indent);
        y -= style.fontSize * 0.25;
      } else if (plainText(block.runs)) {
        drawText(layout(block.runs, style.fontSize, contentWidth, { pre: block.pre }), style.fontSize, colors.text);
        y -= style.fontSize * 0.7;
      }
    }
  });

  if (style.pageNumbers) {
    const pages = doc.getPages();
    pages.forEach((p, i) => {
      const text = `${i + 1} / ${pages.length}`;
      const width = faceFor().widthOfTextAtSize(text, 8);
      p.drawText(text, { x: (pageWidth - width) / 2, y: margin / 2 - 3, size: 8, font: faceFor(), color: colors.text });
    });
  }
  return Buffer.from(await doc.save());
}
