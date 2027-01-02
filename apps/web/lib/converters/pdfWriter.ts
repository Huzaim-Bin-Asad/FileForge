import { PDFDocument, PDFString, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { type Align, type Block, type ImageFile, type Run, type Section, plainText } from "./document";
import { ConversionError } from "./errors";
import type { ReadyExtras } from "./extras";
import { toEncodable } from "./pdf";
import { encryptPdf } from "./pdfEncrypt";
import { HEADING_SCALE, LINE_HEIGHT, LINK_COLOR, MARGIN_POINTS, PAGE_POINTS, toPdfFont, type OutputStyle } from "./style";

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
  size: number;
  width: number;
  /** The run it came from, for its color, underline and link. */
  run?: Run;
}
type Line = Piece[];

const widthOf = (line: Line) => line.reduce((sum, piece) => sum + piece.width, 0);
/** A line is as tall as its largest text. */
const sizeOf = (line: Line, size: number) => (line.length ? Math.max(...line.map((piece) => piece.size)) : size);

function color(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Addresses come both ways, and encoding twice would break them. */
function decodeURISafe(address: string): string {
  try {
    return decodeURI(address);
  } catch {
    return address;
  }
}

export async function writePdf(sections: Section[], name: string, style: OutputStyle, extras: ReadyExtras = {}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.setTitle(name);
  const mainFont = toPdfFont(style.font);
  /** The style's font, and any others that parts of the text are in. */
  const families = new Map<keyof typeof FACES, PDFFont[]>();
  for (const key of new Set<keyof typeof FACES>([mainFont, ...sections.flatMap((s) => s.blocks.flatMap((b) => ("runs" in b ? b.runs.flatMap((r) => (r.font ? [toPdfFont(r.font)] : [])) : [])))])) {
    families.set(key, await Promise.all(FACES[key].map((face) => doc.embedFont(face))));
  }
  const mono = await doc.embedFont(StandardFonts.Courier);
  const supported = new Set(families.get(mainFont)![0]!.getCharacterSet());
  const faceFor = (bold?: boolean, italic?: boolean, font: keyof typeof FACES = mainFont) => families.get(font)![(bold ? 1 : 0) + (italic ? 2 : 0)]!;

  const [short, long] = PAGE_POINTS[style.pageSize];
  const [pageWidth, pageHeight] = extras.landscape ? [long, short] : [short, long];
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

  const pictures = new Map<ImageFile, PDFImage>();
  async function load(file: ImageFile): Promise<void> {
    if (pictures.has(file)) return;
    try {
      pictures.set(file, await (file.format === "png" ? doc.embedPng(file.data) : doc.embedJpg(file.data)));
    } catch (err) {
      console.error("Reading a picture failed", err);
      throw new ConversionError("One of your pictures couldn’t be read. Remove it, or save it as a new PNG or JPEG first.", 422);
    }
  }
  for (const section of sections) for (const block of section.blocks) if (block.type === "image") await load(block.file);
  if (extras.logo) await load(extras.logo);

  /** Where each heading ended up, for the list of contents. */
  const headings: { text: string; level: number; page: PDFPage; y: number }[] = [];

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
  function layout(runs: Run[], baseSize: number, width: number, { bold = false, pre = false } = {}): Line[] {
    const lines: Line[] = [[]];
    let used = 0;
    const put = (text: string, font: PDFFont, size: number, w: number, run: Run) => {
      const line = lines.at(-1)!;
      const last = line.at(-1);
      if (last?.run === run) {
        last.text += text;
        last.width += w;
      } else line.push({ text, font, size, width: w, run });
      used += w;
    };
    const wrap = () => {
      lines.push([]);
      used = 0;
    };
    for (const run of runs) {
      const font = pre ? mono : faceFor(bold || run.bold, run.italic, run.font && toPdfFont(run.font));
      const size = baseSize * (run.size ?? 1);
      run.text.split("\n").forEach((part, i) => {
        if (i > 0) wrap();
        for (const token of toEncodable(part, supported).match(/\s+|\S+/g) ?? []) {
          const blank = !token.trim();
          const w = font.widthOfTextAtSize(token, size);
          if (used + w <= width) {
            if (!blank || used > 0 || pre) put(token, font, size, w, run);
            continue;
          }
          if (blank) continue;
          if (used > 0) wrap();
          if (w <= width) {
            put(token, font, size, w, run);
            continue;
          }
          for (const char of token) {
            const cw = font.widthOfTextAtSize(char, size);
            if (used > 0 && used + cw > width) wrap();
            put(char, font, size, cw, run);
          }
        }
      });
    }
    return lines;
  }

  /** Makes part of a page a link, to an address or to a place in the document. */
  function addLink(on: PDFPage, rect: [number, number, number, number], to: string | { page: PDFPage; y: number }) {
    const { context } = doc;
    const target = typeof to === "string" ? { A: context.obj({ Type: "Action", S: "URI", URI: PDFString.of(encodeURI(decodeURISafe(to))) }) } : { Dest: context.obj([to.page.ref, "XYZ", null, to.y, null]) };
    on.node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0], ...target })));
  }

  function drawLine(line: Line, x: number, baseline: number, fill: ReturnType<typeof rgb>) {
    for (const { text, font, size, width, run } of line) {
      const ink = run?.color ? color(run.color) : run?.href ? color(LINK_COLOR) : fill;
      if (run?.highlight) page.drawRectangle({ x, y: baseline - size * 0.24, width, height: size * 1.2, color: color(run.highlight) });
      if (text.trim()) page.drawText(text, { x, y: baseline, size, font, color: ink });
      const stroke = (y: number) => page.drawLine({ start: { x, y }, end: { x: x + width, y }, thickness: Math.max(0.5, size / 18), color: ink });
      if (run?.underline || run?.href) stroke(baseline - size * 0.12);
      if (run?.strike) stroke(baseline + size * 0.28);
      if (run?.href) addLink(page, [x, baseline - size * 0.25, x + width, baseline + size], run.href);
      x += width;
    }
  }

  function drawText(lines: Line[], baseSize: number, fill: ReturnType<typeof rgb>, { indent = 0, align = "left" as Align, bar = false } = {}) {
    for (const line of lines) {
      const size = sizeOf(line, baseSize);
      room(size * leading);
      const last = line.at(-1);
      // A space at the end of a line would push it off center.
      const trailing = last && align !== "left" ? last.font.widthOfTextAtSize(last.text.slice(last.text.trimEnd().length), last.size) : 0;
      const spare = contentWidth - indent - widthOf(line) + trailing;
      if (bar) page.drawRectangle({ x: margin, y: y - size * leading, width: 2.5, height: size * leading, color: colors.border });
      drawLine(line, margin + indent + (align === "center" ? spare / 2 : align === "right" ? spare : 0), y - size, fill);
      y -= size * leading;
    }
  }

  function drawImage({ file, width, align, caption }: Extract<Block, { type: "image" }>) {
    const picture = pictures.get(file)!;
    const size = Math.max(6, style.fontSize - 1.5);
    const lines = caption ? layout([{ text: caption, italic: true }], size, contentWidth) : [];
    const under = lines.length * size * leading + (lines.length ? 4 : 0);
    const scale = Math.min((contentWidth * width) / 100 / file.width, (top - margin - under - 2) / file.height);
    const [w, h] = [file.width * scale, file.height * scale];
    room(h + under);
    page.drawImage(picture, { x: margin + (align === "center" ? (contentWidth - w) / 2 : align === "right" ? contentWidth - w : 0), y: y - h, width: w, height: h });
    y -= h + (lines.length ? 4 : 0);
    drawText(lines, size, colors.text, { align });
    y -= style.fontSize * 0.8;
  }

  function drawHeading(level: number, runs: Run[], align?: Align) {
    const size = style.fontSize * HEADING_SCALE[level - 1]!;
    const lines = layout(runs, size, contentWidth, { bold: true });
    if (y < top) y -= size * 0.6;
    // A heading alone at the foot of a page belongs with what follows it.
    room(Math.min(lines.length * size * leading + style.fontSize * leading * 2, top - margin));
    headings.push({ text: plainText(runs).replace(/\s+/g, " "), level, page, y });
    drawText(lines, size, colors.heading, { align });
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
          drawLine(line, x + CELL_PAD, y - CELL_PAD - size - i * lineHeight + size * 0.1, isHeader ? colors.headerText : colors.text)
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
      if (block.type === "heading") drawHeading(block.level, block.runs, block.align);
      else if (block.type === "table") drawTable(block);
      else if (block.type === "image") drawImage(block);
      else if (block.type === "break") newPage();
      else if (block.type === "rule") {
        room(style.fontSize * 1.5);
        y -= style.fontSize * 0.5;
        page.drawLine({ start: { x: margin, y }, end: { x: margin + contentWidth, y }, thickness: 0.75, color: colors.border });
        y -= style.fontSize;
      } else if (block.type === "item") {
        const indent = 16 * (block.depth + 1);
        const lines = layout(block.runs, style.fontSize, contentWidth - indent);
        const size = sizeOf(lines[0]!, style.fontSize);
        room(size * leading);
        const baseline = y - size;
        if (block.checked === undefined) {
          const mark = block.ordered ? `${block.index}.` : "•";
          const font = faceFor();
          const markWidth = font.widthOfTextAtSize(mark, style.fontSize);
          drawLine([{ text: mark, font, size: style.fontSize, width: markWidth }], margin + indent - markWidth - 5, baseline, colors.text);
        } else {
          const side = style.fontSize * 0.75;
          const left = margin + indent - side - 4;
          page.drawRectangle({ x: left, y: baseline, width: side, height: side, borderColor: colors.text, borderWidth: 0.8 });
          if (block.checked) {
            const tick = [[0.18, 0.5], [0.42, 0.22], [0.84, 0.82]].map(([dx, dy]) => ({ x: left + side * dx!, y: baseline + side * dy! }));
            for (const i of [0, 1]) page.drawLine({ start: tick[i]!, end: tick[i + 1]!, thickness: 1.1, color: colors.text });
          }
        }
        drawText(lines, style.fontSize, colors.text, { indent });
        y -= style.fontSize * 0.25;
      } else if (!plainText(block.runs)) {
        room(style.fontSize * leading);
        y -= style.fontSize * (leading + 0.7);
      } else {
        const indent = block.quote ? 16 : 0;
        drawText(layout(block.runs, style.fontSize, contentWidth - indent, { pre: block.pre }), style.fontSize, colors.text, { indent, align: block.align, bar: block.quote });
        y -= style.fontSize * 0.7;
      }
    }
  });

  const body = doc.getPages();
  if (extras.contents && headings.length) drawContents();
  const numbered = doc.getPages();
  if (extras.cover) drawCover(extras.cover);

  /** Text on one line, cut short if it has to be. */
  function fitted(text: string, size: number, width: number, font = faceFor()): string {
    let fits = toEncodable(text.replace(/\s+/g, " ").trim(), supported);
    if (font.widthOfTextAtSize(fits, size) <= width) return fits;
    while (fits && font.widthOfTextAtSize(`${fits}…`, size) > width) fits = fits.slice(0, -1);
    return `${fits.trimEnd()}…`;
  }

  function drawContents() {
    const size = style.fontSize;
    const step = size * 1.9;
    const titleSize = size * HEADING_SCALE[0]!;
    const entries = headings.filter((h) => h.level <= 3);
    const perPage = Math.max(1, Math.floor((top - margin - titleSize * 2) / step));
    const count = Math.ceil(entries.length / perPage);
    const pages = Array.from({ length: count }, (_, i) => doc.insertPage(i, [pageWidth, pageHeight]));
    entries.forEach((entry, i) => {
      page = pages[Math.floor(i / perPage)]!;
      const row = i % perPage;
      if (row === 0) page.drawText("Contents", { x: margin, y: top - titleSize, size: titleSize, font: faceFor(true), color: colors.heading });
      const baseline = top - titleSize * 2 - row * step - size;
      const left = margin + (entry.level - 1) * 16;
      const number = String(body.indexOf(entry.page) + 1 + count);
      const numberWidth = faceFor().widthOfTextAtSize(number, size);
      const text = fitted(entry.text, size, pageWidth - margin - left - numberWidth - 24, faceFor(entry.level === 1));
      page.drawText(text, { x: left, y: baseline, size, font: faceFor(entry.level === 1), color: colors.text });
      page.drawText(number, { x: pageWidth - margin - numberWidth, y: baseline, size, font: faceFor(), color: colors.text });
      const from = left + faceFor(entry.level === 1).widthOfTextAtSize(text, size) + 6;
      page.drawLine({ start: { x: from, y: baseline + 1 }, end: { x: pageWidth - margin - numberWidth - 6, y: baseline + 1 }, thickness: 0.5, color: colors.border, dashArray: [1, 3] });
      addLink(page, [left, baseline - size * 0.4, pageWidth - margin, baseline + size], entry);
    });
  }

  function drawCover(cover: NonNullable<ReadyExtras["cover"]>) {
    page = doc.insertPage(0, [pageWidth, pageHeight]);
    y = pageHeight * 0.66;
    const size = style.fontSize;
    if (extras.logo) {
      const scale = Math.min(140 / extras.logo.width, 70 / extras.logo.height);
      page.drawImage(pictures.get(extras.logo)!, { x: margin, y: top - extras.logo.height * scale, width: extras.logo.width * scale, height: extras.logo.height * scale });
    }
    const write = (text: string, scale: number, fill: ReturnType<typeof rgb>, bold = false) => {
      for (const line of layout([{ text }], size * scale, contentWidth, { bold })) {
        // One page is all a cover has.
        if (y - size * scale < margin) return;
        drawLine(line, margin, y - size * scale, fill);
        y -= size * scale * 1.25;
      }
      y -= size * 0.8;
    };
    if (cover.title) write(cover.title, 3, colors.heading, true);
    if (cover.subtitle) write(cover.subtitle, 1.5, colors.text);
    page.drawRectangle({ x: margin, y: y - 2, width: 64, height: 3, color: colors.heading });
    y -= size * 2;
    if (cover.author) write(cover.author, 1.15, colors.text, true);
    if (cover.date) write(cover.date, 1, colors.text);
  }

  const place = extras.pageNumbers ?? (style.pageNumbers ? "center" : "none");
  numbered.forEach((p, i) => {
    const put = (text: string, where: string, baseline: number, size = 8) => {
      const line = fitted(text, size, contentWidth * (where === "center" ? 0.3 : 0.62));
      const width = faceFor().widthOfTextAtSize(line, size);
      const x = where === "center" ? (pageWidth - width) / 2 : where === "right" ? pageWidth - margin - width : margin;
      p.drawText(line, { x, y: baseline, size, font: faceFor(), color: colors.text });
    };
    const foot = margin / 2 - 3;
    const head = pageHeight - margin / 2 - 3;
    if (place !== "none") put(`${i + 1} / ${numbered.length}`, place, foot);
    if (extras.footer) put(extras.footer, place === "left" ? "right" : "left", foot);
    if (extras.header) put(extras.header, "left", head);
    if (extras.logo) {
      const scale = Math.min(120 / extras.logo.width, Math.min(28, margin - 14) / extras.logo.height);
      const [width, height] = [extras.logo.width * scale, extras.logo.height * scale];
      p.drawImage(pictures.get(extras.logo)!, { x: pageWidth - margin - width, y: pageHeight - margin / 2 - height / 2, width, height });
    }
  });
  if (extras.watermark) {
    const text = toEncodable(extras.watermark.trim(), supported);
    const font = faceFor(true);
    const angle = Math.atan2(pageHeight, pageWidth);
    const size = Math.min(110, (Math.hypot(pageWidth, pageHeight) * 0.7) / Math.max(font.widthOfTextAtSize(text, 1), 1));
    const half = font.widthOfTextAtSize(text, size) / 2;
    for (const p of doc.getPages()) {
      p.drawText(text, {
        x: pageWidth / 2 - half * Math.cos(angle) + size * 0.35 * Math.sin(angle),
        y: pageHeight / 2 - half * Math.sin(angle) - size * 0.35 * Math.cos(angle),
        size, font, color: colors.text, opacity: 0.12, rotate: degrees((angle * 180) / Math.PI),
      });
    }
  }

  for (const bytes of extras.attachments ?? []) {
    let pages: PDFPage[];
    try {
      const other = await PDFDocument.load(bytes);
      // A damaged file can open and still have no pages to copy.
      pages = await doc.copyPages(other, other.getPageIndices());
    } catch (err) {
      console.error("Reading an added PDF failed", err);
      throw new ConversionError("A PDF you added couldn’t be opened. It may be damaged or password-protected.", 422);
    }
    for (const page of pages) doc.addPage(page);
  }

  if (extras.password) {
    await encryptPdf(doc, extras.password);
    return Buffer.from(await doc.save({ useObjectStreams: false }));
  }
  return Buffer.from(await doc.save());
}
