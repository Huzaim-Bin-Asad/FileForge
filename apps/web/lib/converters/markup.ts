import { MAX_DEPTH, type Block, type Run, pushTable, safeHref, tidyRuns } from "./document";

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", shy: "", ensp: " ", emsp: " ", thinsp: " ",
  zwnj: "", zwj: "", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„",
  laquo: "«", raquo: "»", hellip: "…", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", deg: "°", plusmn: "±",
  times: "×", divide: "÷", frac12: "½", frac14: "¼", frac34: "¾", euro: "€", pound: "£", yen: "¥", cent: "¢", sect: "§",
  para: "¶", iexcl: "¡", iquest: "¿", larr: "←", rarr: "→", uarr: "↑", darr: "↓", le: "≤", ge: "≥", ne: "≠", minus: "−",
  szlig: "ß", aelig: "æ", AElig: "Æ", oslash: "ø", Oslash: "Ø", aring: "å", Aring: "Å", ccedil: "ç", Ccedil: "Ç",
  ntilde: "ñ", Ntilde: "Ñ",
};
/** é, ü, Â and the rest of the accented vowels: a letter plus a combining mark. */
const ACCENTS: Record<string, string> = { acute: "\u0301", grave: "\u0300", circ: "\u0302", uml: "\u0308", tilde: "\u0303" };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]{2,8}\d{0,2});/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code = /^#x/i.test(body) ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
      return valid ? String.fromCodePoint(code) : "";
    }
    if (Object.hasOwn(ENTITIES, body)) return ENTITIES[body]!;
    const mark = ACCENTS[body.slice(1)];
    return mark ? (body[0]! + mark).normalize("NFC") : whole;
  });
}

export type Token =
  | { kind: "text"; text: string }
  | { kind: "open"; name: string; attrs: string; selfClosing: boolean }
  | { kind: "close"; name: string };

/** Elements whose contents are not text to read. */
const SKIPPED = new Set(["script", "style", "title", "template", "svg", "noscript", "iframe", "textarea"]);

/** The end of a tag, ignoring any ">" inside a quoted attribute. */
function tagEnd(source: string, from: number): number {
  let quote = "";
  for (let i = from; i < source.length; i++) {
    const c = source[i]!;
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === ">") return i;
  }
  return -1;
}

/** Splits HTML or XML into tags and text in one pass, so a hostile file can't make it slow. */
export function* tokenize(source: string, skipped = SKIPPED): Generator<Token> {
  let at = 0;
  while (at < source.length) {
    const open = source.indexOf("<", at);
    if (open === -1) {
      yield { kind: "text", text: decodeEntities(source.slice(at)) };
      return;
    }
    if (open > at) yield { kind: "text", text: decodeEntities(source.slice(at, open)) };

    if (source.startsWith("<!--", open)) {
      const end = source.indexOf("-->", open + 4);
      if (end === -1) return;
      at = end + 3;
      continue;
    }
    if (source.startsWith("<![CDATA[", open)) {
      const end = source.indexOf("]]>", open);
      yield { kind: "text", text: source.slice(open + 9, end === -1 ? undefined : end) };
      if (end === -1) return;
      at = end + 3;
      continue;
    }
    if (!/[a-z/!?]/i.test(source[open + 1] ?? "")) {
      yield { kind: "text", text: "<" };
      at = open + 1;
      continue;
    }
    const end = tagEnd(source, open + 1);
    if (end === -1) {
      yield { kind: "text", text: decodeEntities(source.slice(open)) };
      return;
    }
    const inner = source.slice(open + 1, end);
    at = end + 1;
    const name = inner.match(/^\/?([a-z][^\s/>]*)/i)?.[1]?.toLowerCase();
    if (!name) continue;
    if (inner[0] === "/") {
      yield { kind: "close", name };
      continue;
    }
    const selfClosing = inner.endsWith("/");
    if (skipped.has(name) && !selfClosing) {
      const close = new RegExp(`</${name}`, "gi");
      close.lastIndex = at;
      const found = close.exec(source);
      const closeEnd = found ? source.indexOf(">", found.index) : -1;
      if (closeEnd === -1) return;
      at = closeEnd + 1;
      continue;
    }
    yield { kind: "open", name, attrs: inner.slice(name.length), selfClosing };
  }
}

export function attribute(attrs: string, name: string): string | undefined {
  for (const m of attrs.matchAll(/([^\s=/"'>]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    if (m[1]!.toLowerCase() === name) return decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return undefined;
}

const BLOCK_TAGS = new Set(
  ("p div section article header footer main nav aside form fieldset address figure figcaption blockquote dl dt dd hr body " +
    "ul ol li h1 h2 h3 h4 h5 h6 pre table caption thead tbody tfoot tr td th").split(" ")
);
const span = (attrs: string, name: string) => Math.min(Math.max(Number(attribute(attrs, name)) || 1, 1), 50);

/**
 * For each table in order, whether it only arranges the page. Many pages and
 * most emails are laid out with tables, and their text is not a table's.
 */
function findLayoutTables(html: string): boolean[] {
  const tables: { layout: boolean; said: boolean; rows: number; width: number; cells: number; total: number; rich: number; isRich: boolean }[] = [];
  const open: number[] = [];
  for (const token of tokenize(html)) {
    if (token.kind === "text") continue;
    const { name } = token;
    const table = tables[open.at(-1) ?? -1];
    if (token.kind === "close") {
      if (name === "table") open.pop();
      continue;
    }
    if (name === "table") {
      if (table) table.isRich = true;
      open.push(tables.length);
      const layout = /^(presentation|none)$/i.test(attribute(token.attrs, "role") ?? "");
      tables.push({ layout, said: false, rows: 0, width: 0, cells: 0, total: 0, rich: 0, isRich: false });
    } else if (!table) continue;
    else if (name === "th" || name === "thead" || name === "caption") table.said = true;
    if (!table || name === "table") continue;
    if (name === "tr" || name === "td" || name === "th") {
      // What the cell before this one held.
      if (table.isRich) table.rich++;
      table.isRich = false;
    }
    if (name === "tr") {
      table.rows++;
      table.cells = 0;
    } else if (name === "td" || name === "th") {
      table.total++;
      table.cells += span(token.attrs, "colspan");
      table.width = Math.max(table.width, table.cells);
    } else if (/^(h[1-6]|ul|ol)$/.test(name)) table.isRich = true;
  }
  return tables.map((t) => t.layout || (!t.said && (t.rows < 2 || t.width < 2 || (t.rich + (t.isRich ? 1 : 0)) * 4 >= Math.max(t.total, 1))));
}

/** The headings, paragraphs, lists and tables of an HTML page. `keepTables` is for when the caller has already sorted them out. */
export function htmlToBlocks(html: string, { keepTables = false } = {}): Block[] {
  const layout = keepTables ? [] : findLayoutTables(html);
  let seen = 0;
  const blocks: Block[] = [];
  let runs: Run[] = [];
  let heading = 0;
  let pre = 0;
  let bold = 0;
  let italic = 0;
  const hrefs: (string | undefined)[] = [];
  const lists: { ordered: boolean; index: number }[] = [];
  let marker: { ordered: boolean; index: number; depth: number } | null = null;
  let table: {
    rows: string[][];
    row: string[] | null;
    cell: string | null;
    colspan: number;
    rowspan: number;
    /** Rows each column is still covered for by a taller cell above. */
    covered: number[];
    header: boolean;
    nested: number;
  } | null = null;

  function flush() {
    const tidy = tidyRuns(runs, pre > 0);
    runs = [];
    if (tidy.length === 0) return;
    if (heading) blocks.push({ type: "heading", level: heading, runs: tidy });
    else if (marker) blocks.push({ type: "item", ...marker, runs: tidy });
    else blocks.push({ type: "paragraph", runs: tidy, ...(pre > 0 && { pre: true }) });
    marker = null;
  }
  function add(text: string) {
    if (table && table.cell !== null) table.cell += text;
    else runs.push({ text, bold: bold > 0 || undefined, italic: italic > 0 || undefined, href: hrefs.at(-1) });
  }
  function skipCovered() {
    while (table!.covered[table!.row!.length]! > 0) {
      table!.covered[table!.row!.length]!--;
      table!.row!.push("");
    }
  }
  function endCell() {
    if (!table || table.cell === null) return;
    for (let i = 0; i < table.colspan; i++) {
      table.covered[table.row!.length] = table.rowspan - 1;
      table.row!.push(i === 0 ? table.cell : "");
    }
    table.cell = null;
  }
  function endRow() {
    endCell();
    if (!table?.row) return;
    skipCovered();
    table.rows.push(table.row);
    table.row = null;
  }
  function endTable() {
    if (!table) return;
    endRow();
    flush();
    pushTable(blocks, table.rows, table.header);
    table = null;
  }

  for (const token of tokenize(html)) {
    if (token.kind === "text") {
      add(pre > 0 ? token.text.replace(/\r\n?/g, "\n") : token.text.replace(/[ \t\r\n\f]+/g, " "));
      continue;
    }
    const { name } = token;
    const opening = token.kind === "open";

    if (name === "br") add("\n");
    else if (name === "b" || name === "strong") bold = Math.max(0, bold + (opening ? 1 : -1));
    else if (name === "i" || name === "em") italic = Math.max(0, italic + (opening ? 1 : -1));
    else if (name === "a") {
      if (!opening) hrefs.pop();
      else if (!token.selfClosing) hrefs.push(safeHref(attribute(token.attrs, "href")));
    }
    if (!BLOCK_TAGS.has(name)) continue;

    if (table) {
      if (name === "table") {
        if (opening) {
          table.nested++;
          seen++;
        } else if (table.nested > 0) table.nested--;
        else endTable();
      } else if (table.nested === 0 && name === "tr") {
        endRow();
        if (opening) table.row = [];
      } else if (table.nested === 0 && (name === "td" || name === "th")) {
        endCell();
        if (!opening) continue;
        table.row ??= [];
        skipCovered();
        table.cell = "";
        table.colspan = span(token.attrs, "colspan");
        table.rowspan = span(token.attrs, "rowspan");
        if (name === "th" && table.rows.length === 0) table.header = true;
      } else if (table.cell !== null) table.cell += "\n";
      else flush();
      continue;
    }

    flush();
    if (/^h[1-6]$/.test(name)) heading = opening ? Number(name[1]) : 0;
    else if (name === "pre") pre = Math.max(0, pre + (opening ? 1 : -1));
    else if (name === "ul" || name === "ol") {
      marker = null;
      if (!opening) lists.pop();
      else lists.push({ ordered: name === "ol", index: (Number(attribute(token.attrs, "start")) || 1) - 1 });
    } else if (name === "li") {
      marker = null;
      if (!opening) continue;
      const list = lists.at(-1);
      if (list) list.index++;
      marker = { ordered: list?.ordered ?? false, index: list?.index ?? 1, depth: Math.min(Math.max(0, lists.length - 1), MAX_DEPTH) };
    } else if (name === "table" && opening && !layout[seen++]) {
      table = { rows: [], row: null, cell: null, colspan: 1, rowspan: 1, covered: [], header: false, nested: 0 };
    }
  }
  endTable();
  flush();
  return blocks;
}
