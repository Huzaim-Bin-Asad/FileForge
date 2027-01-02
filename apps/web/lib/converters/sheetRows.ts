import { type Block, type Section, plainText, pushTable } from "./document";

/**
 * A spreadsheet is rows and columns, so text going into one is laid out that
 * way: numbered entries, "Name: value" lines and comma-separated lines get
 * columns, and everything else gets a row per line.
 */

/** The fewest entries or lines that count as a pattern and not a coincidence. */
const MIN_ROWS = 3;

/**
 * Numbered entries, including a table whose rows were run together into one
 * paragraph: "# Name 1 First one. 2 Second one. 3 Third one." Each number has to
 * follow the last, and start a line or come after the end of a sentence.
 */
function splitNumbered(text: string): { before: string; rows: string[][] } | null {
  const starts: { at: number; end: number }[] = [];
  for (const m of text.matchAll(/(?<=^|\s)(\d{1,5})[.)]?\s+(?=[\p{Lu}\p{Lo}"'“‘(])/gu)) {
    if (Number(m[1]) !== starts.length + 1) continue;
    const before = text.slice(0, m.index);
    if (starts.length && !/([.!?;:…]["'”’)]*\s+|\n\s*)$/.test(before)) continue;
    starts.push({ at: m.index, end: m.index + m[0].length });
  }
  if (starts.length < MIN_ROWS) return null;
  return {
    before: text.slice(0, starts[0]!.at).trim(),
    rows: starts.map(({ end }, i) => [String(i + 1), text.slice(end, starts[i + 1]?.at).replace(/\s+/g, " ").trim()]),
  };
}

/** One line of comma-separated values, where quotes can hold a comma. */
function splitValues(line: string, separator: string): string[] {
  const cells = [""];
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i]!;
    if (char === '"' && quoted && line[i + 1] === '"') cells[cells.length - 1] += line[++i];
    else if (char === '"' && (quoted || !cells.at(-1)!.trim())) quoted = !quoted;
    else if (char === separator && !quoted) cells.push("");
    else cells[cells.length - 1] += char;
  }
  return cells.map((cell) => cell.trim());
}

/** Lines that all split into the same number of short values. */
function splitDelimited(lines: string[]): string[][] | null {
  if (lines.length < 2) return null;
  for (const separator of ["|", ";", ","]) {
    const rows = lines.map((line) => splitValues(separator === "|" ? line.replace(/^\s*\||\|\s*$/g, "") : line, separator));
    const width = rows[0]!.length;
    if (width < 2 || rows.some((row) => row.length !== width || row.some((cell) => cell.length > 80))) continue;
    // Ordinary sentences have commas too, and a space after each.
    if (separator === "," && (lines.some((line) => /[.!?]$/.test(line.trim())) || (width < 3 && (lines.length < MIN_ROWS || lines.some((line) => /, /.test(line)))))) continue;
    return rows;
  }
  return null;
}

/** "Name: value", but not a sentence that happens to have a colon, or a time or address. */
function splitLabel(line: string): [string, string] | null {
  const m = line.match(/^([^:.!?]{1,40}):\s+(\S.{0,119})$/);
  return m ? [m[1]!.trim(), m[2]!.trim()] : null;
}

/** Text in reading order, a paragraph per line, with the lines that make columns turned into tables. */
function layOutLines(blocks: Block[], lines: string[]): void {
  for (let i = 0; i < lines.length; ) {
    let end = i;
    while (end < lines.length && splitLabel(lines[end]!)) end++;
    if (end - i >= 2) {
      pushTable(blocks, lines.slice(i, end).map((line) => splitLabel(line)!));
      i = end;
    } else blocks.push({ type: "paragraph", runs: [{ text: lines[i++]! }] });
  }
}

function layOut(blocks: Block[]): Block[] {
  const out: Block[] = [];
  /** Paragraphs next to each other, which are looked at together. */
  let lines: string[] = [];
  const flush = () => {
    if (!lines.length) return;
    const text = lines.join("\n");
    const values = splitDelimited(lines);
    const numbered = values ? null : splitNumbered(text);
    if (values) pushTable(out, values);
    else if (numbered) {
      const { before, rows } = numbered;
      // A row of column names, when the text starts with one for the numbers.
      const names = before.match(/^(?:.*\n)*(#|no\.?|nr\.?|s\.?no\.?|sr\.?(?: ?no\.?)?|№)\s+(\S.{0,119})$/iu);
      const above = names ? before.slice(0, before.lastIndexOf("\n") + 1) : before;
      if (above.trim()) layOutLines(out, above.split("\n").filter((line) => line.trim()));
      pushTable(out, names ? [[names[1]!, names[2]!], ...rows] : rows, !!names);
    } else layOutLines(out, lines);
    lines = [];
  };
  for (const block of blocks) {
    if (block.type === "paragraph" && !block.pre) {
      lines.push(...plainText(block.runs).split("\n").filter((line) => line.trim()));
      continue;
    }
    flush();
    out.push(block);
  }
  flush();
  return out;
}

/** Done the same way for the preview and the file, which edits rely on. */
export const toSheetRows = (sections: Section[]): Section[] => sections.map((section) => ({ ...section, blocks: layOut(section.blocks) }));
