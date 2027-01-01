import { type Block, type Run, pushTable, tidyRuns } from "./document";

/**
 * Works out headings, lists, tables and paragraphs from where text sits on a
 * PDF's pages and how big and bold it is. PDFs don't record any of that, so
 * these are good guesses, and text it can't place stays as paragraphs.
 */
export interface Piece {
  text: string;
  /** Left and right edges, and the baseline measured up from the foot of the page. */
  x: number;
  right: number;
  y: number;
  size: number;
  bold: boolean;
  italic: boolean;
}
export interface PdfPage {
  height: number;
  /** In the order the file draws them, which is usually reading order. */
  pieces: Piece[];
}

interface Segment {
  x: number;
  right: number;
  pieces: Piece[];
}
interface Line {
  y: number;
  size: number;
  /** Stretches of text with wide gaps between them, such as the cells of a row. */
  segments: Segment[];
  bold: boolean;
}

/** In multiples of the text size. */
const COLUMN_GAP = 0.8;
const BULLET = /^[•◦▪●○■‣·\uf0b7\u2013-]$/;
const BULLET_START = /^[•◦▪●○■‣·\uf0b7]\s*(?=\S)|^[\u2013-]\s+(?=\S)/;
const NUMBER_START = /^(\d{1,3})[.)]\s+(?=\S)/;
const PAGE_NUMBER = /^(page\s+)?\d{1,4}(\s*(\/|of)\s*\d{1,4})?$/i;

const rawText = (pieces: Piece[]) => pieces.map((p) => p.text).join("");
const lineText = (line: Line) => line.segments.map((s) => rawText(s.pieces).trim()).join("  ");
const left = (line: Line) => line.segments[0]!.x;
const right = (line: Line) => line.segments.at(-1)!.right;

function mostCommon(values: [number, number][], fallback: number): number {
  const weights = new Map<number, number>();
  for (const [value, weight] of values) weights.set(value, (weights.get(value) ?? 0) + weight);
  return [...weights].reduce((best, entry) => (entry[1] > best[1] ? entry : best), [fallback, 0])[0];
}

function makeLine(pieces: Piece[]): Line {
  const sorted = [...pieces].sort((a, b) => a.x - b.x);
  const size = mostCommon(sorted.map((p) => [p.size, p.text.trim().length]), sorted[0]!.size);
  const segments: Segment[] = [];
  for (const piece of sorted) {
    const last = segments.at(-1);
    const gap = last ? piece.x - last.right : Infinity;
    if (!last || gap > size * COLUMN_GAP) {
      segments.push({ x: piece.x, right: piece.right, pieces: [piece] });
      continue;
    }
    const before = last.pieces.at(-1)!;
    const spaced = gap > size * 0.15 && !/\s$/.test(before.text) && !/^\s/.test(piece.text);
    last.pieces.push(spaced ? { ...piece, text: ` ${piece.text}` } : piece);
    last.right = Math.max(last.right, piece.right);
  }
  return { y: sorted[0]!.y, size, segments, bold: sorted.every((p) => p.bold) };
}

/** A page's lines from top to bottom, one list per column of text. */
function toColumns(pieces: Piece[]): Line[][] {
  const columns: Piece[][] = [];
  let lowest = Infinity;
  for (const piece of pieces) {
    // Going a long way back up means a new column. A short way is the next cell of a row.
    if (!columns.length || piece.y > lowest + piece.size * 10) {
      columns.push([]);
      lowest = Infinity;
    }
    columns.at(-1)!.push(piece);
    lowest = Math.min(lowest, piece.y);
  }
  return columns.map((column) => {
    const lines: Piece[][] = [];
    for (const piece of [...column].sort((a, b) => b.y - a.y)) {
      const line = lines.at(-1);
      if (line && line[0]!.y - piece.y < Math.min(line[0]!.size, piece.size) * 0.4) line.push(piece);
      else lines.push([piece]);
    }
    return lines.map(makeLine);
  });
}

/* ---------- Tables ---------- */

/** Where the columns are: the stretches across the page that text covers in any row. */
function columnSpans(lines: Line[]): { x: number; right: number }[] {
  const spans: { x: number; right: number }[] = [];
  for (const s of lines.flatMap((line) => line.segments).sort((a, b) => a.x - b.x)) {
    const last = spans.at(-1);
    if (last && s.x <= last.right + 1) last.right = Math.max(last.right, s.right);
    else spans.push({ x: s.x, right: s.right });
  }
  return spans;
}

const isListLine = (line: Line) => {
  const first = rawText(line.segments[0]!.pieces).trim();
  return line.segments.length === 2 && (BULLET.test(first) || first === "o" || /^\d{1,3}[.)]$/.test(first));
};
const isRow = (line: Line | undefined) => !!line && line.segments.length > 1 && !isListLine(line);

/** The index after the last line of the table starting at `start`, or `start` when there is none. */
function tableEnd(lines: Line[], start: number): number {
  if (!isRow(lines[start])) return start;
  let end = start + 1;
  let rows = 1;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (lines[i - 1]!.y - line.y > line.size * 5) break;
    if (isRow(line)) {
      end = i + 1;
      rows++;
      continue;
    }
    // A cell that wraps, or a row with one cell filled, as long as it lines up with a column.
    const spans = columnSpans(lines.slice(start, i));
    const near = lines[i - 1]!.y - line.y < line.size * 2.5;
    const inColumn = spans.some((s, c) => left(line) >= s.x - 2 && left(line) <= s.right && right(line) < (spans[c + 1]?.x ?? Infinity));
    if (!near || isListLine(line) || !inColumn) break;
    if (!isRow(lines[i + 1]) && left(line) <= spans[0]!.right) break;
    end = i + 1;
  }
  return rows > 1 ? end : start;
}

/** Joins stretches no row fills both of, such as a centred heading above a column set to the left. */
function tableColumns(lines: Line[]): { x: number; right: number }[] {
  const fills = (line: Line, span: { x: number; right: number }) => line.segments.some((s) => s.x >= span.x - 1 && s.right <= span.right + 1);
  const columns: { x: number; right: number }[] = [];
  for (const span of columnSpans(lines)) {
    const last = columns.at(-1);
    if (last && !lines.some((line) => fills(line, last) && fills(line, span))) last.right = span.right;
    else columns.push({ ...span });
  }
  return columns;
}

const isFigure = (text: string) => !/\p{L}/u.test(text);

function readTable(lines: Line[]): { rows: string[][]; header: boolean } | null {
  const columns = tableColumns(lines);
  if (columns.length < 2) return null;
  const gaps = lines.slice(1).map((line, i) => (lines[i]!.y - line.y) / line.size);
  const widest = Math.max(...gaps);

  const rows: string[][] = [];
  let above: (Segment | undefined)[] = [];
  lines.forEach((line, i) => {
    const filled: (Segment | undefined)[] = columns.map((c) => line.segments.find((s) => s.x >= c.x - 1 && s.right <= c.right + 1));
    const cells = columns.map((c) =>
      line.segments.filter((s) => s.x >= c.x - 1 && s.right <= c.right + 1).map((s) => rawText(s.pieces).trim()).join(" ")
    );
    const gap = i > 0 ? gaps[i - 1]! : Infinity;
    // Close under text that had filled its cell, so this is more of the same row.
    const wraps =
      gap < 1.7 &&
      (!cells[0] || widest >= gap * 1.2) &&
      filled.every((segment, c) => {
        if (!segment) return true;
        const before = above[c];
        if (!before || isFigure(cells[c]!) || isFigure(rawText(before.pieces))) return false;
        const word = ((segment.right - segment.x) * cells[c]!.split(" ")[0]!.length) / cells[c]!.length;
        return before.right + word + line.size > columns[c]!.right;
      });
    const previous = rows.at(-1);
    if (previous && wraps) cells.forEach((cell, c) => (previous[c] = [previous[c], cell].filter(Boolean).join(" ")));
    else rows.push(cells);
    above = filled;
  });
  return { rows, header: lines[0]!.bold && !lines[1]!.bold };
}

/* ---------- Everything else ---------- */

interface Measures {
  /** The size most of the text is set in. */
  body: number;
  /** Heading sizes, biggest first. */
  sizes: number[];
  /** Whether a short bold line means a heading, which it doesn't when most text is bold. */
  boldHeads: boolean;
  /** Usual distance between lines of a paragraph, in multiples of the text size. */
  leading: number;
}

const isShort = (line: Line, max: number) => {
  const text = lineText(line);
  return text.length <= max && /\p{L}/u.test(text);
};
const isBig = (line: Line, body: number) => line.size >= body * 1.12 && isShort(line, 160);

function headingLevel(line: Line, m: Measures): number | null {
  if (line.segments.length > 1 && !isListLine(line)) return null;
  if (isBig(line, m.body)) return Math.min(m.sizes.indexOf(line.size) + 1 || 1, 6);
  const text = lineText(line);
  if (m.boldHeads && line.bold && line.size >= m.body * 0.98 && isShort(line, 80) && !/[.,;:]$/.test(text) && !BULLET_START.test(text)) {
    return Math.min(m.sizes.length + 1, 6);
  }
  return null;
}

function toRuns(line: Line): Run[] {
  return line.segments.flatMap((segment, s) =>
    segment.pieces.map((p, i): Run => ({
      text: s > 0 && i === 0 ? ` ${p.text}` : p.text,
      ...(p.bold && { bold: true }),
      ...(p.italic && { italic: true }),
    }))
  );
}

/** Adds the next line of a paragraph. A word split by a hyphen stays in one piece. */
function joinLine(runs: Run[], line: Line): void {
  const end = runs.at(-1);
  const next = toRuns(line);
  if (end && !/\s$/.test(end.text) && !/\p{L}-$/u.test(end.text)) end.text += " ";
  runs.push(...next);
}

/** Takes the bullet or number off the front. */
function withoutMark(runs: Run[], length: number): Run[] {
  const out: Run[] = [];
  let left = length;
  for (const run of runs) {
    const cut = Math.min(left, run.text.length);
    left -= cut;
    if (cut < run.text.length) out.push({ ...run, text: run.text.slice(cut) });
  }
  return out;
}

function toBlocks(lines: Line[], m: Measures): Block[] {
  const blocks: Block[] = [];
  /** How far right lines starting about here reach, to tell a full line from a short last one. */
  const reach = (line: Line) =>
    lines.reduce((max, other) => (Math.abs(left(other) - left(line)) < line.size * 3 && other.segments.length === 1 ? Math.max(max, right(other)) : max), right(line));
  const follows = (previous: Line, line: Line) => {
    if (Math.abs(previous.size - line.size) > 0.6) return false;
    if (previous.y - line.y > line.size * m.leading * 1.25) return false;
    // If the next word would have fitted, the line was ended on purpose.
    const text = lineText(line);
    const word = ((right(line) - left(line)) * (text.match(/^\S+/)?.[0].length ?? 0)) / Math.max(text.length, 1);
    return right(previous) + word + line.size * 2 > reach(previous);
  };

  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!;

    const end = tableEnd(lines, i);
    if (end > i) {
      const part = lines.slice(i, end);
      const segments = part.flatMap((l) => l.segments);
      const average = segments.reduce((n, s) => n + rawText(s.pieces).length, 0) / segments.length;
      const spans = columnSpans(part);
      if (average > 38 && spans.length > 1) {
        // Two columns of running text that the file draws line by line.
        for (const span of spans) {
          const column = part.flatMap((l) => {
            const inside = l.segments.filter((s) => s.x >= span.x - 1 && s.right <= span.right + 1);
            return inside.length ? [{ ...l, segments: inside }] : [];
          });
          blocks.push(...toBlocks(column, m));
        }
        i = end;
        continue;
      }
      const table = readTable(part);
      if (table && table.rows.length > 1) {
        pushTable(blocks, table.rows, table.header);
        i = end;
        continue;
      }
    }

    const level = headingLevel(line, m);
    if (level) {
      const runs = toRuns(line);
      let last = line;
      i++;
      while (lines[i] && lines[i]!.size === line.size && lines[i]!.bold === line.bold && headingLevel(lines[i]!, m) === level && follows(last, lines[i]!)) {
        joinLine(runs, lines[i]!);
        last = lines[i++]!;
      }
      // Headings have a look of their own, so their own bold would be doubled up.
      const tidy = tidyRuns(runs.map(({ text }) => ({ text })));
      if (tidy.length) blocks.push({ type: "heading", level, runs: tidy });
      continue;
    }

    const text = rawText(line.segments[0]!.pieces).trimStart() + (line.segments.length > 1 ? " " : "");
    const number = text.match(NUMBER_START) ?? (isListLine(line) ? text.match(/^(\d{1,3})[.)]\s*/) : null);
    const mark = number ?? text.match(BULLET_START) ?? (isListLine(line) ? text.match(/^\S\s*/) : null);
    const runs = toRuns(line);
    if (runs[0]) runs[0].text = runs[0].text.trimStart();
    let last = line;
    i++;
    while (lines[i]) {
      const next = lines[i]!;
      const nextText = lineText(next);
      if (isRow(next) || isListLine(next) || BULLET_START.test(nextText) || NUMBER_START.test(nextText) || headingLevel(next, m)) break;
      if (mark ? left(next) < left(line) - 2 : left(next) > left(last) + line.size) break;
      if (!follows(last, next)) break;
      joinLine(runs, next);
      last = next;
      i++;
    }
    const tidy = tidyRuns(mark ? withoutMark(runs, mark[0].trimEnd().length) : runs);
    if (!tidy.length) continue;
    if (mark) blocks.push({ type: "item", ordered: !!number, index: number ? Number(number[1]) : 1, depth: Math.round(left(line)), runs: tidy });
    else blocks.push({ type: "paragraph", runs: tidy });
  }
  return nestItems(blocks);
}

/** Items carry their left edge as `depth` until the whole list is known. */
function nestItems(blocks: Block[]): Block[] {
  const out: Block[] = [];
  let edges: number[] = [];
  for (const block of blocks) {
    if (block.type !== "item" || block.depth <= 8) {
      if (block.type !== "item") edges = [];
      out.push(block);
      continue;
    }
    while (edges.length && block.depth < edges.at(-1)! - 4) edges.pop();
    if (!edges.length || block.depth > edges.at(-1)! + 4) edges.push(block.depth);
    out.push({ ...block, depth: Math.min(edges.length - 1, 8) });
  }
  return out;
}

/** One list of blocks for each page. */
export function layoutPages(pages: PdfPage[]): Block[][] {
  const columns = pages.map(({ height, pieces }) =>
    toColumns(pieces.filter((p) => p.text.trim()).map((p) => ({ ...p, size: Math.round(p.size * 2) / 2 || 1 }))).map((lines) =>
      // Page numbers would land in the middle of sentences.
      pages.length > 1 ? lines.filter((l) => !(PAGE_NUMBER.test(lineText(l)) && (l.y < height * 0.08 || l.y > height * 0.92))) : lines
    )
  );
  const all = columns.flat(2);
  const length = (line: Line) => lineText(line).length;
  const body = mostCommon(all.map((line) => [line.size, length(line)]), 11);
  const total = all.reduce((n, line) => n + length(line), 0);
  const measures: Measures = {
    body,
    sizes: [...new Set(all.filter((line) => isBig(line, body) && line.segments.length === 1).map((line) => line.size))].sort((a, b) => b - a),
    boldHeads: all.reduce((n, line) => n + (line.bold ? length(line) : 0), 0) < total * 0.4,
    leading: mostCommon(
      columns.flat().flatMap((lines) =>
        lines.slice(1).flatMap((line, i): [number, number][] => {
          const gap = (lines[i]!.y - line.y) / line.size;
          return line.size === body && lines[i]!.size === body && length(lines[i]!) > 40 && gap > 0.8 && gap < 2.4 ? [[Math.round(gap * 20) / 20, 1]] : [];
        })
      ),
      1.25
    ),
  };
  return columns.map((page) => page.flatMap((lines) => toBlocks(lines, measures)));
}

/** Runs pages together, joining a sentence that carries on over the break. */
export function joinPages(pages: Block[][]): Block[] {
  const out: Block[] = [];
  for (const page of pages) {
    const [first, ...rest] = page;
    if (!first) continue;
    const last = out.at(-1);
    const end = last && last.type !== "table" ? last.runs.at(-1)?.text : undefined;
    if (last && last.type !== "table" && last.type !== "heading" && first.type === "paragraph" && end && !/[.!?:]["”’)]?$/.test(end) && /^\p{Ll}/u.test(first.runs[0]!.text)) {
      last.runs = tidyRuns([...last.runs, { text: " " }, ...first.runs]);
    } else out.push(first);
    out.push(...rest);
  }
  return out;
}
