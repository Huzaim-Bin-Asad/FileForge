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
/** A straight line or the edge of a box. Across when `y1` equals `y2`, and upright when `x1` equals `x2`. */
export interface Rule {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}
export interface PdfPage {
  height: number;
  pieces: Piece[];
  rules: Rule[];
  /** Middles of small drawn shapes. Web browsers draw bullets this way. */
  dots: { x: number; y: number }[];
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
  /** The pieces it was made from. */
  from: Piece[];
  /** Set when this stands for a table already found, which the page's text flows around. */
  table?: FoundTable;
}
type Table = Extract<Block, { type: "table" }>;
interface FoundTable {
  x: number;
  right: number;
  top: number;
  bottom: number;
  block: Table;
  /** The text it holds, which is taken off the page. */
  used: Piece[];
}
interface Span {
  x: number;
  right: number;
}

/** In multiples of the text size. */
const COLUMN_GAP = 0.8;
/** A gap this wide was put there on purpose, such as before a date set to the right. */
const SPREAD_GAP = 2;
const BULLET = /^[•◦▪●○■‣·\uf0b7\u2013-]$/;
const BULLET_START = /^[•◦▪●○■‣·\uf0b7]\s*(?=\S)|^[\u2013-]\s+(?=\S)/;
const NUMBER_START = /^(\d{1,3})[.)]\s+(?=\S)/;
/** "Total 771.00" */
const AMOUNT = /^(\S+\s+){0,2}\S?\d[\d.,]*[.,]\d{2}$/;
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

function makeLine(pieces: Piece[], columnGap = COLUMN_GAP): Line {
  const sorted = [...pieces].sort((a, b) => a.x - b.x);
  const size = mostCommon(sorted.map((p) => [p.size, p.text.trim().length]), sorted[0]!.size);
  const segments: Segment[] = [];
  for (const piece of sorted) {
    const last = segments.at(-1);
    const gap = last ? piece.x - last.right : Infinity;
    if (!last || gap > size * columnGap) {
      segments.push({ x: piece.x, right: piece.right, pieces: [piece] });
      continue;
    }
    const before = last.pieces.at(-1)!;
    const spaced = gap > size * 0.15 && !/\s$/.test(before.text) && !/^\s/.test(piece.text);
    last.pieces.push(spaced ? { ...piece, text: ` ${piece.text}` } : piece);
    last.right = Math.max(last.right, piece.right);
  }
  return { y: sorted[0]!.y, size, segments, bold: sorted.every((p) => p.bold), from: pieces };
}

/** Lines of text from top to bottom, however the file orders them. */
function toLines(pieces: Piece[], columnGap?: number): Line[] {
  const lines: Piece[][] = [];
  for (const piece of [...pieces].sort((a, b) => b.y - a.y)) {
    const line = lines.at(-1);
    if (line && line[0]!.y - piece.y < Math.min(line[0]!.size, piece.size) * 0.4) line.push(piece);
    else lines.push([piece]);
  }
  return lines.map((line) => makeLine(line, columnGap));
}

const isListLine = (line: Line) => {
  const first = rawText(line.segments[0]!.pieces).trim();
  return line.segments.length === 2 && (BULLET.test(first) || first === "o" || /^\d{1,3}[.)]$/.test(first));
};
const isRow = (line: Line | undefined) => !!line && !line.table && line.segments.length > 1 && !isListLine(line);
/** Text at both ends of a line, which stays a line of its own. */
const isSpread = (line: Line) =>
  isRow(line) && line.segments.some((s, i) => i > 0 && s.x - line.segments[i - 1]!.right > line.size * SPREAD_GAP);

/* ---------- Tables ---------- */
/* Lined-up text alone is weak evidence: dates in a CV, forms and contents pages all have it. */

/** Where the columns are: the stretches across the page that text covers in any row. */
function columnSpans(lines: Line[]): Span[] {
  const spans: Span[] = [];
  for (const s of lines.flatMap((line) => line.segments).sort((a, b) => a.x - b.x)) {
    const last = spans.at(-1);
    if (last && s.x <= last.right + 1) last.right = Math.max(last.right, s.right);
    else spans.push({ x: s.x, right: s.right });
  }
  return spans;
}

/** Joins stretches no row fills both of, such as a centred heading above a column set to the left. */
function tableColumns(lines: Line[]): Span[] {
  const fills = (line: Line, span: Span) => line.segments.some((s) => s.x >= span.x - 1 && s.right <= span.right + 1);
  const columns: Span[] = [];
  for (const span of columnSpans(lines)) {
    const last = columns.at(-1);
    if (last && !lines.some((line) => fills(line, last) && fills(line, span))) last.right = span.right;
    else columns.push({ ...span });
  }
  return columns;
}

const isFigure = (text: string) => /\d/.test(text) && !/\p{L}{2}/u.test(text);
/** Goes by where text starts, so that none is left out when it runs past its column. */
const inColumn = (line: Line, columns: Span[], c: number) => line.segments.filter((s) => Math.max(0, columns.findLastIndex((column) => column.x <= s.x + 1)) === c);
const cellsOf = (line: Line, columns: Span[]) => columns.map((_, c) => inColumn(line, columns, c).map((s) => rawText(s.pieces).trim()).join(" "));

/** Rows from lines, joining those that only carry on a cell from the line above. */
function toRows(lines: Line[], columns: Span[]): string[][] {
  const gaps = lines.slice(1).map((line, i) => (lines[i]!.y - line.y) / line.size);
  const widest = Math.max(...gaps);
  const rows: string[][] = [];
  let above: (Segment | undefined)[] = [];
  lines.forEach((line, i) => {
    const filled = columns.map((_, c) => inColumn(line, columns, c)[0] as Segment | undefined);
    const cells = cellsOf(line, columns);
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
    if (previous && wraps) addTo(previous, cells);
    else rows.push(cells);
    above = filled;
  });
  return rows;
}
const addTo = (row: string[], cells: string[]) => cells.forEach((cell, c) => (row[c] = [row[c], cell].filter(Boolean).join(" ")));

function toTable(rows: string[][], header: boolean): Table | null {
  const blocks: Block[] = [];
  pushTable(blocks, rows, header);
  const [block] = blocks;
  return block?.type === "table" && block.rows.length > 1 ? block : null;
}

/** The index after the last line that could belong to a table starting at `start`. */
function rowsEnd(lines: Line[], start: number): number {
  let end = start + 1;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!;
    const gap = lines[i - 1]!.y - line.y;
    if (line.table || gap > line.size * 5) break;
    if (isRow(line)) {
      end = i + 1;
      continue;
    }
    // A cell that wraps, or a row with one cell filled, as long as it lines up with a column.
    const spans = columnSpans(lines.slice(start, i));
    const fits = spans.some((s, c) => left(line) >= s.x - 2 && left(line) <= s.right && right(line) < (spans[c + 1]?.x ?? Infinity));
    if (gap > line.size * 2.5 || isListLine(line) || !fits) break;
    if (!isRow(lines[i + 1]) && left(line) <= spans[0]!.right) break;
    end = i + 1;
  }
  return end;
}

/** A table with no lines drawn around it, which has to look like one in every other way. */
function findPlainTable(lines: Line[], start: number): { end: number; block: Table } | null {
  if (!isRow(lines[start])) return null;
  const end = rowsEnd(lines, start);
  const part = lines.slice(start, end);
  const columns = tableColumns(part);
  const rows = part.length > 1 && columns.length > 1 ? toRows(part, columns) : [];
  if (rows.length < 3) return null;

  const aligned = columns.every((_, c) => {
    const cells = part.slice(1).flatMap((line) => inColumn(line, columns, c).slice(0, 1));
    const lines = (edge: (s: Segment) => number) => {
      const common = mostCommon(cells.map((s) => [Math.round(edge(s) / 3), 1]), 0);
      return cells.filter((s) => Math.abs(edge(s) / 3 - common) <= 1).length >= cells.length * 0.8;
    };
    return lines((s) => s.x) || lines((s) => s.right) || lines((s) => (s.x + s.right) / 2);
  });
  const filled = rows.filter((row) => row.filter(Boolean).length >= Math.min(columns.length, Math.max(2, columns.length - 1))).length;
  if (!aligned || filled < rows.length * 0.7) return null;

  const header = lines[start]!.bold && !lines[start + 1]!.bold && rows[0]!.every(Boolean);
  const body = rows.slice(1);
  const share = (c: number) => body.filter((row) => isFigure(row[c]!)).length / body.length;
  const text = body.flat().filter((cell) => cell && !isFigure(cell));
  const average = text.reduce((n, cell) => n + cell.length, 0) / Math.max(text.length, 1);
  const gaps = part.slice(1).map((line, i) => (part[i]!.y - line.y) / line.size);
  // Two columns are usually labels, dates or addresses, so they need headings and figures or clearly separate rows.
  const isTable =
    columns.length > 2
      ? average <= 30 || (header && Math.max(...gaps) > 1.7)
      : header && (share(1) >= 0.6 || (rows.length < part.length && Math.max(...gaps) > Math.min(...gaps) * 1.3));
  const block = isTable ? toTable(rows, header) : null;
  return block && { end, block };
}

const near = (a: number, b: number) => Math.abs(a - b) <= 3;
/** Sorted, with near-equal values counted once. */
const distinct = (values: number[]) => [...values].sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1]! > 3);

/** Lines drawn in several strokes, such as one per cell, as one. */
function joinRules(rules: Rule[], across: boolean): Rule[] {
  const at = (r: Rule) => (across ? r.y1 : r.x1);
  const from = (r: Rule) => (across ? r.x1 : r.y1);
  const to = (r: Rule) => (across ? r.x2 : r.y2);
  const out: Rule[] = [];
  let row: Rule[] = [];
  const close = () => {
    for (const rule of row.sort((a, b) => from(a) - from(b))) {
      const last = out.at(-1);
      if (last && row.includes(last) && from(rule) <= to(last) + 3) {
        if (across) last.x2 = Math.max(last.x2, rule.x2);
        else last.y2 = Math.max(last.y2, rule.y2);
      } else out.push(rule);
    }
    row = [];
  };
  for (const rule of rules.map((r) => ({ ...r })).sort((a, b) => at(a) - at(b))) {
    if (row.length && at(rule) - at(row[0]!) > 1.5) close();
    row.push(rule);
  }
  close();
  return out;
}

/** Sets of lines that touch, each of which could be a table's grid. */
function gridsOf(rules: Rule[]): Rule[][] {
  const grids: Rule[][] = [];
  const left = new Set(rules);
  for (const first of rules) {
    if (!left.delete(first)) continue;
    const grid = [first];
    for (let i = 0; i < grid.length; i++) {
      const a = grid[i]!;
      for (const b of left) {
        if (a.x1 - 3 <= b.x2 && b.x1 - 3 <= a.x2 && a.y1 - 3 <= b.y2 && b.y1 - 3 <= a.y2) {
          left.delete(b);
          grid.push(b);
        }
      }
    }
    grids.push(grid);
  }
  return grids;
}

const isInside = (p: Piece, t: Pick<FoundTable, "x" | "right" | "top" | "bottom">) => {
  const x = (p.x + p.right) / 2;
  const y = p.y + p.size * 0.3;
  return x > t.x - 2 && x < t.right + 2 && y > t.bottom - 1 && y < t.top + 1;
};

/** A table whose cells are boxed in. */
function readGrid(grid: Rule[], pieces: Piece[]): FoundTable | null {
  const box = {
    x: Math.min(...grid.map((r) => r.x1)),
    right: Math.max(...grid.map((r) => r.x2)),
    top: Math.max(...grid.map((r) => r.y2)),
    bottom: Math.min(...grid.map((r) => r.y1)),
  };
  // Short ones are underlines and boxes inside a cell.
  const upright = joinRules(grid.filter((r) => r.x1 === r.x2), false).filter((r) => r.y2 - r.y1 > (box.top - box.bottom) * 0.3);
  const across = joinRules(grid.filter((r) => r.y1 === r.y2), true).filter((r) => r.x2 - r.x1 > (box.right - box.x) * 0.2);
  const xs = distinct([box.x, ...upright.map((r) => r.x1), box.right]);
  const ys = distinct([box.bottom, ...across.map((r) => r.y1), box.top]).reverse();
  if (xs.length < 3) return null;

  const inside = pieces.filter((p) => isInside(p, box));
  const columnOf = (p: Piece) => Math.max(0, xs.findLastIndex((x) => x <= p.x + Math.min(p.size, (p.right - p.x) / 2)));
  const columns = xs.slice(0, -1).map((x, c) => ({ x, right: xs[c + 1]! }));
  const rows: string[][] = [];
  const bold: boolean[] = [];
  for (let r = 0; r < ys.length - 1; r++) {
    const strip = inside.filter((p) => p.y + p.size * 0.3 < ys[r]! && p.y + p.size * 0.3 >= ys[r + 1]!);
    if (!strip.length) continue;
    const cells = columns.map((_, c) => toLines(strip.filter((p) => columnOf(p) === c)).map(lineText));
    // Lines between the columns only, so the rows have to come from the text.
    if (ys.length === 2) {
      const split = toLines(strip).map((line): Line => {
        const parts = columns.map((_, c) => line.from.filter((p) => columnOf(p) === c)).filter((part) => part.length);
        return { ...line, segments: parts.map((part) => makeLine(part, Infinity).segments[0]!) };
      });
      rows.push(...toRows(split, columns));
    }
    else rows.push(cells.map((lines) => lines.join(" ")));
    bold.push(strip.every((p) => p.bold));
  }
  // One boxed row split in two is a page with a sidebar, unless the text inside lines up in rows.
  if (ys.length === 2 && rows.filter((row) => row.filter(Boolean).length > 1).length < Math.max(3, rows.length * 0.7)) return null;
  const filled = rows.flat().filter(Boolean);
  // One with a page's worth in each box is there for layout.
  if (filled.reduce((n, cell) => n + cell.length, 0) > filled.length * 300) return null;
  const used = columns.map((_, c) => rows.some((row) => row[c]));
  const block = toTable(rows.map((row) => row.filter((_, c) => used[c])), bold[0] === true && bold[1] === false);
  return block && { ...box, block, used: inside };
}

/** More than fit on a page as rows. */
const MAX_ROW_RULES = 150;

/** A table with lines only between its rows, or only around its headings and foot. */
function readRuledRows(rules: Rule[], pieces: Piece[]): FoundTable[] {
  const found: FoundTable[] = [];
  const used = new Set<Piece>();
  const wide = rules.filter((r) => r.x2 - r.x1 > 100).sort((a, b) => b.y1 - a.y1);
  if (wide.length > MAX_ROW_RULES) return [];
  const done = new Set<Rule>();
  for (const first of wide) {
    if (done.has(first)) continue;
    const same = wide.filter((r) => near(r.x1, first.x1) && near(r.x2, first.x2));
    same.forEach((r) => done.add(r));
    if (same.length < 2) continue;
    const middle = (p: Piece) => (p.x + p.right) / 2;
    // Cells can sit closer here, as the lines already show that this is a table.
    const lines = toLines(pieces.filter((p) => !used.has(p) && middle(p) > first.x1 - 3 && middle(p) < first.x2 + 3), 0.45);
    /** The text under each line, down to the next. */
    const strips = same.slice(0, -1).map((rule, i) => lines.filter((l) => l.y < rule.y1 && l.y >= same[i + 1]!.y1));
    const heights = same.slice(1).map((rule, i) => same[i]!.y1 - rule.y1).sort((a, b) => a - b);
    const usual = heights[Math.floor(heights.length / 2)]!;

    for (let s = 0; s < strips.length; ) {
      const over = lines.findLast((l) => l.y >= same[s]!.y1);
      const heads = over && !over.from.some((p) => used.has(p)) && isRow(over) && over.y - same[s]!.y1 < over.size * 2 ? [over] : [];
      // A title above the headings isn't one of them.
      const from = strips[s]!.findIndex(isRow);
      if (from > 0 && strips[s]!.length > from && strips[s]![from]!.bold && !strips[s + 1]?.[0]?.bold) strips[s] = strips[s]!.slice(from);
      // As far down as the text keeps to columns.
      const all = [...heads];
      let end = s;
      for (; end < strips.length && strips[end]!.length; end++) {
        const strip = strips[end]!;
        // A title between two tables, and not a row: alone, and with more room or a new heading row after it.
        const next = strips[end + 1]?.[0];
        const isTitle = end > s && strip.length === 1 && !isRow(strip[0]) && isRow(next) && (next!.bold || same[end]!.y1 - same[end + 1]!.y1 > usual * 1.8);
        // Or the next table's title and headings, both above its first line.
        const foot = strip.at(-1)!;
        const isNext = end > s && isRow(foot) && ((strip.length > 1 && !isRow(strip[0]) && same[end]!.y1 - same[end + 1]!.y1 > usual * 1.8) || (foot.bold && all[0]!.bold && !all.at(-1)!.bold));
        if (isTitle || isNext || tableColumns([...all, ...strip]).length < 2) break;
        all.push(...strip);
      }
      // All of it, or only headings and what is under them.
      const table = [end, s + 2].filter((e) => e > s && e <= end).reduce<FoundTable | null>((best, e) => best ?? build(s, e, heads), null);
      if (table) {
        found.push(table);
        table.used.forEach((p) => used.add(p));
        s = same.findIndex((r) => r.y1 === table.bottom);
      } else s++;
    }

    function build(s: number, e: number, heads: Line[]): FoundTable | null {
      const parts = [...(heads.length ? [heads] : []), ...strips.slice(s, e)];
      const all = parts.flat();
      const columns = tableColumns(all);
      if (columns.length < 2) return null;
      const groups = parts.map((part) => toRows(part, columns));
      const rowsEach = groups.flat().length / groups.length;
      // Either a line under every row, or one under the headings and another at the foot.
      const everyRow = groups.length > 2 && rowsEach <= 1.5;
      const headed = groups.length === 2 && groups[0]!.length === 1 && all[0]!.bold && !all[1]!.bold && groups[1]!.length > 1;
      if (!everyRow && !headed) return null;
      const rows = everyRow ? groups.map((g) => g.reduce((row, more) => (addTo(row, more), row))) : groups.flat();
      if (rows.filter((row) => row.filter(Boolean).length > 1).length < rows.length * 0.7) return null;
      const block = toTable(rows, all[0]!.bold && !all[1]!.bold);
      const top = all[0]!.y + all[0]!.size;
      return block && { x: first.x1, right: first.x2, top, bottom: same[e]!.y1, block, used: all.flatMap((l) => l.from) };
    }
  }
  return found;
}

/** Too many lines means a drawing or a map. */
const MAX_RULES = 3000;
function findRuledTables({ pieces, rules }: PdfPage): FoundTable[] {
  if (rules.length > MAX_RULES) return [];
  const grids: FoundTable[] = [];
  const within = (r: { x1: number; x2: number; y1: number; y2: number }) =>
    grids.some((g) => r.x1 >= g.x - 3 && r.x2 <= g.right + 3 && r.y1 >= g.bottom - 3 && r.y2 <= g.top + 3);
  // Biggest first, as a table inside another's cell is part of that cell.
  const size = (grid: Rule[]) => Math.max(...grid.map((r) => r.x2)) - Math.min(...grid.map((r) => r.x1));
  for (const grid of gridsOf(rules).sort((a, b) => size(b) - size(a))) {
    const table = grid.length > 3 && !grid.every(within) ? readGrid(grid, pieces) : null;
    if (table) grids.push(table);
  }
  const used = new Set(grids.flatMap((g) => g.used));
  const rows = readRuledRows(joinRules(rules.filter((r) => r.y1 === r.y2 && !within(r)), true), pieces.filter((p) => !used.has(p)));
  return [...grids, ...rows];
}

/* ---------- Columns of text ---------- */

/** Where a page splits into text side by side: what is in each column, for lines up to `end`. */
function findColumns(lines: Line[], start: number, body: number, isTableAt: (i: number) => boolean): { end: number; sides: Line[][] } | null {
  let free: Span[] = [{ x: Math.min(...lines.map(left)), right: Math.max(...lines.map(right)) }];
  let end = start;
  for (; end < lines.length && end - start < 400; end++) {
    const line = lines[end]!;
    if (end > start && isTableAt(end)) break;
    const next = free.flatMap((gap) => {
      const parts: Span[] = [];
      let x = gap.x;
      for (const s of line.segments) {
        if (s.x > x) parts.push({ x, right: Math.min(s.x, gap.right) });
        x = Math.max(x, s.right);
      }
      if (gap.right > x) parts.push({ x, right: gap.right });
      return parts.filter((p) => p.right - p.x >= (line.table ? body : Math.min(line.size, body)) * COLUMN_GAP);
    });
    if (!next.length) break;
    free = next;
  }
  if (end - start < 3) return null;
  const part = lines.slice(start, end);
  for (const gap of free) {
    const x = (gap.x + gap.right) / 2;
    const sides = splitAt(part, x);
    if (!areColumns(sides[0]!.filter((l) => !l.table), sides[1]!.filter((l) => !l.table))) continue;
    // Text that carries on below the right-hand column, after a gap, comes after both.
    const foot = sides[1]!.at(-1)!.y;
    const after = part.findIndex((l, i) => i > 0 && l.y < foot - 1 && left(l) < x && (part[i - 1]!.y - l.y > l.size * 2.6 || l.size > part[i - 1]!.size * 1.12));
    return after > 0 ? { end: start + after, sides: splitAt(part.slice(0, after), x) } : { end, sides };
  }
  return null;
}

function splitAt(lines: Line[], x: number): Line[][] {
  const pieces = lines.flatMap((l) => (l.table ? [] : l.from));
  return [(at: number) => at < x, (at: number) => at >= x].map((isHere) =>
    [...toLines(pieces.filter((p) => isHere(p.x))), ...lines.filter((l) => l.table && isHere(left(l)))].sort((a, b) => b.y - a.y)
  );
}

/** Whether two stacks of lines are read one after the other, and not across. */
function areColumns(a: Line[], b: Line[]): boolean {
  if (a.length < 3 || b.length < 3) return false;
  const length = (lines: Line[]) => lines.reduce((n, l) => n + lineText(l).length, 0) / lines.length;
  // Numbers and bullets beside their text.
  if (length(a) <= 5) return false;
  if (length(a) >= 25 && length(b) >= 25) return true;
  const alone = (lines: Line[], others: Line[]) => lines.filter((l) => !others.some((o) => Math.abs(o.y - l.y) < l.size * 0.4)).length / lines.length;
  if (alone(a, b) >= 0.25 && alone(b, a) >= 0.25) return true;
  // Blocks under headings of their own, such as two addresses.
  const headed = (lines: Line[]) => lines[0]!.bold && !lines[1]!.bold;
  if (headed(a) && headed(b) && Math.abs(a[0]!.y - b[0]!.y) < a[0]!.size) return true;
  // A narrow column set line for line beside running text.
  const edge = Math.max(...b.map(right));
  const full = b.filter((l) => edge - right(l) < l.size * 5).length;
  return length(b) >= 40 && full >= b.length * 0.6 && alone(a, b) === 0 && a.length >= b.length * 0.5 && a.every((l, i) => i === 0 || a[i - 1]!.y - l.y < l.size * 1.6);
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
  if (line.table || isSpread(line)) return null;
  if (isBig(line, m.body)) return Math.min(m.sizes.indexOf(line.size) + 1 || 1, 6);
  const text = lineText(line);
  if (m.boldHeads && line.bold && line.size >= m.body * 0.98 && isShort(line, 80) && !/[.,;:]$/.test(text) && !AMOUNT.test(text) && !BULLET_START.test(text)) {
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
  /** Where a line's running text starts, which is after the label when it has one at the left. */
  const textLeft = (line: Line) => (isSpread(line) || isListLine(line) ? line.segments.at(-1)!.x : left(line));
  /** How far right lines starting about here reach, to tell a full line from a short last one. */
  const reach = (line: Line) =>
    lines.reduce((max, other) => (!other.table && Math.abs(textLeft(other) - textLeft(line)) < line.size * 3 ? Math.max(max, right(other)) : max), right(line));
  const follows = (previous: Line, line: Line) => {
    // Short lines one under another are an address or a list, unless they run on.
    const isShort = right(previous) - left(previous) < previous.size * 12;
    if (isShort && !headingLevel(previous, m) && !/^\p{Ll}/u.test(lineText(line))) return false;
    if (Math.abs(previous.size - line.size) > 0.6) return false;
    if (previous.y - line.y > line.size * m.leading * 1.25) return false;
    // If the next word would have fitted, the line was ended on purpose.
    const text = lineText(line);
    const word = ((right(line) - left(line)) * (text.match(/^\S+/)?.[0].length ?? 0)) / Math.max(text.length, 1);
    return right(previous) + word + line.size * 2 > reach(previous);
  };

  const tables = new Map<number, ReturnType<typeof findPlainTable>>();
  const tableAt = (i: number) => {
    if (!tables.has(i)) tables.set(i, findPlainTable(lines, i));
    return tables.get(i)!;
  };

  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!;
    if (line.table) {
      blocks.push(line.table.block);
      i++;
      continue;
    }

    const table = tableAt(i);
    if (table) {
      blocks.push(table.block);
      i = table.end;
      continue;
    }

    const columns = findColumns(lines, i, m.body, (at) => tableAt(at) !== null);
    if (columns) {
      for (const side of columns.sides) blocks.push(...toBlocks(side, m));
      i = columns.end;
      continue;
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
      if (next.table || isSpread(next) || isListLine(next) || BULLET_START.test(nextText) || NUMBER_START.test(nextText) || headingLevel(next, m)) break;
      // Text under "Label:   text" carries on only where that text began. A date at the right has nothing under it.
      const underText = near(left(next), line.segments.at(-1)!.x);
      if (isRow(line) && !mark && (isSpread(line) || !near(left(next), left(line))) ? !underText : mark ? left(next) < left(line) - 2 : left(next) > left(last) + line.size) break;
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

/** Shapes just left of some text, level with the middle of its letters. */
function toBullets(dots: PdfPage["dots"], pieces: Piece[]): Piece[] {
  if (dots.length > 2000) return [];
  return dots.flatMap(({ x, y }) => {
    const beside = pieces
      .filter((p) => p.x > x && p.x - x < p.size * 2.5 && Math.abs(p.y + p.size * 0.3 - y) < p.size * 0.25)
      .sort((a, b) => a.x - b.x)[0];
    // Anything further left means the shape is in the middle of a line.
    if (!beside || pieces.some((p) => p.right < x && x - p.right < p.size * 2.5 && Math.abs(p.y - beside.y) < 2)) return [];
    return [{ ...beside, text: "•", x: x - 2, right: x + 2, bold: false, italic: false }];
  });
}

/** One list of blocks for each page. */
export function layoutPages(pages: PdfPage[]): Block[][] {
  const read = pages.map((page) => {
    const text = page.pieces.filter((p) => p.text.trim()).map((p) => ({ ...p, size: Math.round(p.size * 2) / 2 || 1 }));
    const pieces = [...text, ...toBullets(page.dots, text)];
    const tables = findRuledTables({ ...page, pieces });
    const used = new Set(tables.flatMap((t) => t.used));
    const lines = toLines(pieces.filter((p) => !used.has(p)))
      // Page numbers would land in the middle of sentences.
      .filter((l) => !(pages.length > 1 && PAGE_NUMBER.test(lineText(l)) && (l.y < page.height * 0.08 || l.y > page.height * 0.92)));
    const found = tables.map((table): Line => ({ y: table.top, size: 1, bold: false, segments: [{ x: table.x, right: table.right, pieces: [] }], from: [], table }));
    return [...lines, ...found].sort((a, b) => b.y - a.y);
  });
  const all = read.flat().filter((line) => !line.table);
  const length = (line: Line) => lineText(line).length;
  const body = mostCommon(pages.flatMap((page) => page.pieces.map((p): [number, number] => [Math.round(p.size * 2) / 2 || 1, p.text.trim().length])), 11);
  const total = all.reduce((n, line) => n + length(line), 0);
  const measures: Measures = {
    body,
    sizes: [...new Set(all.filter((line) => isBig(line, body) && line.segments.length === 1).map((line) => line.size))].sort((a, b) => b - a),
    boldHeads: all.reduce((n, line) => n + (line.bold ? length(line) : 0), 0) < total * 0.4,
    leading: mostCommon(
      read.flatMap((lines) =>
        lines.slice(1).flatMap((line, i): [number, number][] => {
          // The line above in the same column, which isn't always the last one down the page.
          const above = lines.slice(Math.max(0, i - 5), i + 1).findLast((l) => !l.table && near(left(l), left(line)));
          const gap = above ? (above.y - line.y) / line.size : 0;
          return above && line.size === body && above.size === body && length(above) > 30 && gap > 0.8 && gap < 2.4 ? [[Math.round(gap * 20) / 20, 1]] : [];
        })
      ),
      1.25
    ),
  };
  return read.map((lines) => toBlocks(lines, measures));
}

/** Runs pages together, joining a sentence that carries on over the break. */
export function joinPages(pages: Block[][]): Block[] {
  const out: Block[] = [];
  for (const page of pages) {
    const [first, ...rest] = page;
    if (!first) continue;
    const last = out.at(-1);
    const open = last && (last.type === "paragraph" || last.type === "item") ? last : undefined;
    const end = open?.runs.at(-1)?.text;
    if (open && first.type === "paragraph" && end && !/[.!?:]["”’)]?$/.test(end) && /^\p{Ll}/u.test(first.runs[0]!.text)) {
      open.runs = tidyRuns([...open.runs, { text: " " }, ...first.runs]);
    } else out.push(first);
    out.push(...rest);
  }
  return out;
}
