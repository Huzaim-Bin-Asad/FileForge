import type { Run } from "@/lib/converters/document";
import { LINK_COLOR } from "@/lib/converters/style";
import { plainText } from "@/lib/runs";
import { screenFont } from "@/lib/screenFonts";

/** Between the text in an editable field and the document's runs. Browser only. */

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function toHtml(runs: Run[]): string {
  return runs
    .map(({ text, bold, italic, underline, strike, color, highlight, font, size, href }) => {
      let html = escape(text);
      if (italic) html = `<i>${html}</i>`;
      if (bold) html = `<b>${html}</b>`;
      if (underline) html = `<u>${html}</u>`;
      if (strike) html = `<s>${html}</s>`;
      const css = [color && `color:${color}`, highlight && `background-color:${highlight}`, font && `font-family:${screenFont(font)}`, size && `font-size:${size}em`].filter(Boolean).join(";");
      const data = [color && `data-color="${color}"`, highlight && `data-highlight="${highlight}"`, font && `data-font="${font}"`, size && `data-size="${size}"`].filter(Boolean).join(" ");
      if (css) html = `<span ${data} style="${css}">${html}</span>`;
      // A span, not a link: clicking has to put the cursor there.
      return href ? `<span data-href="${escape(href)}" style="color:${LINK_COLOR};text-decoration:underline;cursor:pointer">${html}</span>` : html;
    })
    .join("");
}

/** Reads the field back, including what the browser's own bold and line breaks put in it. */
export function toRuns(root: Node): Run[] {
  const runs: Run[] = [];
  const walk = (node: Node, look: Omit<Run, "text">) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.textContent) runs.push({ ...look, text: child.textContent });
        continue;
      }
      if (!(child instanceof HTMLElement)) continue;
      const tag = child.tagName;
      if (tag === "BR") {
        runs.push({ text: "\n" });
        continue;
      }
      if (/^(DIV|P)$/.test(tag) && runs.length) runs.push({ text: "\n" });
      const { href, color, highlight, font, size } = child.dataset;
      walk(child, {
        ...look,
        ...((tag === "B" || tag === "STRONG") && { bold: true }),
        ...((tag === "I" || tag === "EM") && { italic: true }),
        ...(tag === "U" && { underline: true }),
        ...((tag === "S" || tag === "STRIKE" || tag === "DEL") && { strike: true }),
        ...(color && { color }),
        ...(highlight && { highlight }),
        ...(font && { font: font as Run["font"] }),
        ...(size && { size: Number(size) }),
        ...(href && { href }),
      });
    }
  };
  walk(root, {});
  return runs;
}

/** The selected part of a field, counted in characters. Null when the selection is somewhere else. */
export function selectionIn(field: HTMLElement): { from: number; to: number } | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!field.contains(range.startContainer) || !field.contains(range.endContainer)) return null;
  const upTo = (node: Node, offset: number) => {
    const before = document.createRange();
    before.selectNodeContents(field);
    before.setEnd(node, offset);
    return plainText(toRuns(before.cloneContents())).length;
  };
  return { from: upTo(range.startContainer, range.startOffset), to: upTo(range.endContainer, range.endOffset) };
}

/** Selects part of a field, which also gives it focus. Past the end means the end. */
export function selectIn(field: HTMLElement, from: number, to = from) {
  const range = document.createRange();
  range.selectNodeContents(field);
  const find = (at: number): [Node, number] => {
    const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
    let left = at;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const { length } = node.textContent!;
      if (left <= length) return [node, left];
      left -= length;
    }
    return [field, field.childNodes.length];
  };
  range.setStart(...find(from));
  range.setEnd(...find(to));
  field.focus({ preventScroll: true });
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** Puts other text in a field and lets it report that as if it were typed. */
export function rewrite(field: HTMLElement, runs: Run[]) {
  field.innerHTML = toHtml(runs);
  field.dispatchEvent(new InputEvent("input", { bubbles: true }));
}
