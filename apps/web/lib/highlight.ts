/**
 * Splits a snippet into colored pieces. Covers what this site shows, which is
 * curl commands and JSON; anything it doesn't recognize stays plain. Joining
 * the pieces always gives back exactly the original line.
 */
export type TokenKind = "comment" | "string" | "key" | "command" | "flag" | "variable" | "url" | "number";

export interface Token {
  text: string;
  kind?: TokenKind;
}

/** One group per kind, in the order of KINDS. No lookbehind: older Safari can't parse it. */
const PATTERN =
  /("[^"]*"(?=\s*:))|("[^"]*")|(https?:\/\/[^\s"\\]+)|(\$[A-Z_]+)|(-{1,2}[A-Za-z][\w-]*)|\b(curl)\b|\b(\d+(?:\.\d+)?|true|false|null)\b/g;
const KINDS: TokenKind[] = ["key", "string", "url", "variable", "flag", "command", "number"];

/** Shell variables keep their own color inside a string or a URL. */
function withVariables(text: string, kind: TokenKind): Token[] {
  return text
    .split(/(\$[A-Z_]+)/)
    .filter(Boolean)
    .map((part) => ({ text: part, kind: part.startsWith("$") ? "variable" : kind }));
}

export function highlightLine(line: string): Token[] {
  if (line.trimStart().startsWith("#")) return [{ text: line, kind: "comment" }];
  const tokens: Token[] = [];
  let end = 0;
  for (const match of line.matchAll(PATTERN)) {
    const kind = KINDS[match.slice(1).findIndex((group) => group !== undefined)]!;
    // A hyphen inside a word, as in "pdf-word", doesn't start a flag.
    if (kind === "flag" && /\S/.test(line[match.index - 1] ?? "")) continue;
    if (match.index > end) tokens.push({ text: line.slice(end, match.index) });
    if (kind === "string" || kind === "url") tokens.push(...withVariables(match[0], kind));
    else tokens.push({ text: match[0], kind });
    end = match.index + match[0].length;
  }
  if (end < line.length) tokens.push({ text: line.slice(end) });
  return tokens;
}
