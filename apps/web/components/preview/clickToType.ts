import type { Place } from "@/components/preview/editorContext";
import { selectIn } from "@/components/preview/richText";

/** Turns a click on an empty part of the page into a place to type. Browser only. */

const FIELD = '[contenteditable][role="textbox"]';
/** Things that do something of their own when clicked. */
const BUSY = `${FIELD}, button, a, input, textarea, label, figure, table th, table td:not([data-empty]), [role="group"], [data-no-type]`;
/** How near a line of text a click has to be to mean that line. */
const NEAR = 10;
const MAX_LINES = 60;

/** Puts the cursor in a field as near to the click as it can. */
function enter(field: HTMLElement, x: number, y: number) {
  const box = field.getBoundingClientRect();
  const [cx, cy] = [Math.min(Math.max(x, box.left + 1), box.right - 1), Math.min(Math.max(y, box.top + 2), box.bottom - 2)];
  const range = document.caretRangeFromPoint?.(cx, cy);
  if (!range || !field.contains(range.startContainer)) return selectIn(field, Infinity);
  field.focus({ preventScroll: true });
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/**
 * Where a click asks for a new line. Null when it was on something that
 * handles it, or near text, which then gets the cursor instead.
 */
export function placeFor(page: HTMLElement, target: HTMLElement, x: number, y: number): Place | null {
  if (target.closest(BUSY) || !window.getSelection()?.isCollapsed) return null;
  const distance = (el: Element) => {
    const { top, bottom } = el.getBoundingClientRect();
    return Math.max(top - y, y - bottom, 0);
  };
  const nearest = (els: Iterable<HTMLElement>) => [...els].reduce<HTMLElement | null>((best, el) => (best && distance(best) <= distance(el) ? best : el), null);
  const section = target.closest<HTMLElement>("[data-section]") ?? nearest(page.querySelectorAll<HTMLElement>("[data-section]"));
  if (!section) return null;
  const index = Number(section.dataset.section);
  const frames = [...section.querySelectorAll<HTMLElement>("[data-frame]")];
  const textIn = (frame?: HTMLElement) => frame?.querySelector<HTMLElement>(`${FIELD}[data-block]`) ?? null;

  const next = frames.findIndex((frame) => frame.getBoundingClientRect().bottom > y);
  const [above, below] = next < 0 ? [frames.at(-1), undefined] : [frames[next - 1], frames[next]];
  const close = [above, below].filter((frame) => frame !== undefined && textIn(frame) !== null && distance(frame) < NEAR) as HTMLElement[];
  const line = textIn(nearest(close) ?? undefined);
  if (line) {
    enter(line, x, y);
    return null;
  }
  // Nothing follows, so this is the end. An empty last line is as good as a new one.
  if (!below) {
    if (section.dataset.more !== undefined) return null;
    const last = textIn(above);
    if (last && !last.textContent && !above!.querySelector("[data-mark]")) {
      enter(last, x, y);
      return null;
    }
    return { section: index, block: null, side: "below" };
  }
  const texts = [textIn(above), textIn(below)];
  const other = above ? texts[0] ?? texts[1] : texts[1];
  if (other) {
    enter(other, x, y);
    return null;
  }
  return { section: index, block: Number(below.dataset.frame), side: "above" };
}

/** How many empty lines lead from a line down to a click under it. */
export function linesTo(block: number, y: number): number {
  const frame = document.querySelector<HTMLElement>(`[data-frame="${block}"]`);
  if (!frame) return 0;
  const { top, height } = frame.getBoundingClientRect();
  const step = height + parseFloat(getComputedStyle(frame).marginTop);
  return Math.min(Math.max(Math.floor((y - top) / step), 0), MAX_LINES);
}
