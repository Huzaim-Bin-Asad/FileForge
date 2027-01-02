import type { Run } from "@/lib/converters/document";

/** Same as the one in converters/document.ts, which brings the PDF reader along and so can't go to the browser. */
export const plainText = (runs: Run[]) => runs.map((r) => r.text).join("");

export type Look = Omit<Run, "text">;
const LOOKS = ["bold", "italic", "underline", "strike", "color", "highlight", "font", "size", "href"] as const satisfies (keyof Look)[];

/** Whether two runs differ only in their text. */
export const sameLook = (a: Look, b: Look) => LOOKS.every((key) => (a[key] || undefined) === (b[key] || undefined));

/** Joins neighbors that look the same. */
export function joinRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const last = out.at(-1);
    if (last && sameLook(last, run)) last.text += run.text;
    else out.push({ ...run });
  }
  return out;
}

/** The part between two positions, counted in characters. */
export function sliceRuns(runs: Run[], from: number, to = Infinity): Run[] {
  let at = 0;
  return runs.flatMap((run) => {
    const start = at;
    at += run.text.length;
    const text = run.text.slice(Math.max(from - start, 0), Math.max(to - start, 0));
    return text ? [{ ...run, text }] : [];
  });
}

/** Changes how part of the text looks. An undefined value takes that look away. */
export const applyLook = (runs: Run[], from: number, to: number, change: Look): Run[] =>
  joinRuns([...sliceRuns(runs, 0, from), ...sliceRuns(runs, from, to).map((run) => ({ ...run, ...change })), ...sliceRuns(runs, to)]);

/** What everything between two positions has in common. */
export function lookBetween(runs: Run[], from: number, to: number): Look {
  const part = from === to ? sliceRuns(runs, Math.max(from - 1, 0), Math.max(from, 1)) : sliceRuns(runs, from, to);
  const look: Record<string, unknown> = {};
  for (const key of LOOKS) if (part.length && part[0]![key] && part.every((run) => run[key] === part[0]![key])) look[key] = part[0]![key];
  return look;
}
