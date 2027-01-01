import { MAX_DEPTH, type Block, type Run, plainText, pushTable, safeHref, tidyRuns } from "./document";
import { decodeEntities } from "./markup";

const INLINE =
  /\\([!-/:-@[-`{-~])|`([^`]+)`|(!?)\[([^[\]]*)\]\(<?((?:[^()\s<>]|\([^()\s<>]*\))*)>?(?:\s+"[^"]*")?\)|<((?:https?:\/\/|mailto:)[^\s<>]+)>|<(\/?[a-z][^<>]*)>|(\*{1,3}|_{1,3})/gi;

/** Bold, italic, links and code spans. Marks without a partner stay as they were typed. */
export function parseInline(source: string): Run[] {
  type Part = { text: string; mark?: string; opens?: boolean; closes?: boolean; href?: string };
  const parts: Part[] = [];
  /** The last opening mark of each kind still waiting for its partner. */
  const waiting = new Map<string, Part>();
  let at = 0;

  for (const m of source.matchAll(INLINE)) {
    if (m.index > at) parts.push({ text: decodeEntities(source.slice(at, m.index)) });
    at = m.index + m[0].length;
    const [whole, escaped, code, image, label, url, autolink, tag, mark] = m;
    if (escaped !== undefined) parts.push({ text: escaped });
    else if (code !== undefined) parts.push({ text: code });
    else if (label !== undefined) {
      if (image) continue;
      parts.push({ text: plainText(parseInline(label)), href: safeHref(url) });
    } else if (autolink !== undefined) parts.push({ text: autolink.replace(/^mailto:/i, ""), href: safeHref(autolink) });
    else if (tag !== undefined) {
      if (/^br\b/i.test(tag)) parts.push({ text: "\n" });
    } else {
      const before = source[m.index - 1] ?? " ";
      const after = source[at] ?? " ";
      const underscore = whole[0] === "_";
      const part: Part = { text: whole };
      const canClose = /\S/.test(before) && !(underscore && /[\p{L}\p{N}]/u.test(after));
      const canOpen = /\S/.test(after) && !(underscore && /[\p{L}\p{N}]/u.test(before));
      const partner = canClose ? waiting.get(whole) : undefined;
      if (partner) {
        partner.mark = part.mark = mark!;
        partner.opens = part.closes = true;
        waiting.delete(whole);
      } else if (canOpen) waiting.set(whole, part);
      parts.push(part);
    }
  }
  if (at < source.length) parts.push({ text: decodeEntities(source.slice(at)) });

  let bold = 0;
  let italic = 0;
  const runs: Run[] = [];
  for (const part of parts) {
    if (part.mark) {
      const step = part.opens ? 1 : -1;
      if (part.mark.length >= 2) bold += step;
      if (part.mark.length !== 2) italic += step;
      continue;
    }
    runs.push({ text: part.text, bold: bold > 0 || undefined, italic: italic > 0 || undefined, href: part.href });
  }
  return runs;
}

function tableCells(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  const row = line.trim().replace(/^\|/, "");
  for (let i = 0; i < row.length; i++) {
    if (row[i] === "\\" && row[i + 1] === "|") {
      cell += "|";
      i++;
    } else if (row[i] === "|") {
      cells.push(cell.trim());
      cell = "";
    } else cell += row[i];
  }
  if (cell.trim()) cells.push(cell.trim());
  return cells;
}

const isTableRule = (line: string | undefined) =>
  line !== undefined && line.includes("-") && line.includes("|") && tableCells(line).every((c) => /^:?-+:?$/.test(c));

export function markdownToBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  const blocks: Block[] = [];
  /** Text gathered so far for the paragraph or list item being read. */
  let text: string[] = [];
  let item: { ordered: boolean; index: number; depth: number } | null = null;
  /** Indents of the open lists, outermost first. */
  let indents: number[] = [];

  function flush() {
    // Two spaces or a backslash at the end of a line is a line break; otherwise lines run together.
    const joined = text.map((l) => (/( {2}|\\)$/.test(l) ? l.replace(/( +|\\)$/, "") + "<br>" : l + " ")).join("");
    const runs = tidyRuns(parseInline(joined));
    if (runs.length) blocks.push(item ? { type: "item", ...item, runs } : { type: "paragraph", runs });
    text = [];
    item = null;
  }
  function pushCode(code: string[]) {
    const runs = tidyRuns([{ text: code.join("\n") }], true);
    if (runs.length) blocks.push({ type: "paragraph", runs, pre: true });
  }

  let i = 0;
  // Front matter is data for a site builder; kept as written so it can't be mistaken for a heading.
  if (lines[0]?.trim() === "---" && /^[\w-]+:/.test(lines[1] ?? "")) {
    const end = lines.indexOf("---", 1);
    if (end > 0) {
      pushCode(lines.slice(1, end));
      i = end + 1;
    }
  }

  for (; i < lines.length; i++) {
    const raw = lines[i]!.replace(/^ {0,3}(> ?)+/, "");
    const line = raw.trim();
    const indent = raw.length - raw.trimStart().length;

    if (!line) {
      flush();
      continue;
    }
    const fence = line.match(/^(`{3,}|~{3,})/)?.[1];
    if (fence) {
      flush();
      const code: string[] = [];
      while (++i < lines.length && !lines[i]!.trim().startsWith(fence)) code.push(lines[i]!);
      pushCode(code);
      continue;
    }
    if (indent >= 4 && text.length === 0 && indents.length === 0) {
      const code = [raw.slice(4)];
      while (i + 1 < lines.length && /^( {4}|\s*$)/.test(lines[i + 1]!)) code.push(lines[++i]!.slice(4));
      pushCode(code);
      continue;
    }
    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      flush();
      indents = [];
      const runs = tidyRuns(parseInline(headingMatch[2]!.replace(/\s#+$/, "")));
      if (runs.length) blocks.push({ type: "heading", level: headingMatch[1]!.length, runs });
      continue;
    }
    if (text.length && !item && /^(=+|-{2,})$/.test(line)) {
      const runs = tidyRuns(parseInline(text.join(" ")));
      if (runs.length) blocks.push({ type: "heading", level: line[0] === "=" ? 1 : 2, runs });
      text = [];
      continue;
    }
    if (/^([-*_])( *\1){2,}$/.test(line)) {
      flush();
      continue;
    }
    if (line.includes("|") && isTableRule(lines[i + 1])) {
      flush();
      const rows = [tableCells(line)];
      i++;
      while (lines[i + 1]?.includes("|")) rows.push(tableCells(lines[++i]!));
      pushTable(blocks, rows.map((row) => row.map((cell) => plainText(parseInline(cell)))), true);
      continue;
    }
    const itemMatch = line.match(/^(?:[-*+]|(\d{1,9})[.)])\s+(.*)$/);
    if (itemMatch) {
      flush();
      while (indents.length && indent < indents.at(-1)!) indents.pop();
      if (!indents.length || indent > indents.at(-1)! + 1) indents.push(indent);
      item = { ordered: itemMatch[1] !== undefined, index: Number(itemMatch[1] ?? 1), depth: Math.min(indents.length - 1, MAX_DEPTH) };
      text.push(itemMatch[2]!);
      continue;
    }
    // Unindented text after a gap ends the list.
    if (indent === 0 && !item) indents = [];
    text.push(raw.trimStart());
  }
  flush();
  return blocks;
}
