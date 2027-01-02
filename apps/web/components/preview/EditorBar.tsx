"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties, type Dispatch, type FormEvent } from "react";
import { AlignCenter, AlignLeft, AlignRight, Baseline, Bold, ExternalLink, Highlighter, IndentDecrease, IndentIncrease, Italic, Link2, Pencil, Strikethrough, Underline, Unlink, type LucideIcon } from "lucide-react";
import { MAX_DEPTH, hasText, kindOf, type DraftAction, type DraftSection, type DraftText, type TextKind } from "@/components/preview/draft";
import { rewrite, selectIn, selectionIn, toRuns } from "@/components/preview/richText";
import ColorPicker from "@/components/ui/ColorPicker";
import Dropdown from "@/components/ui/Dropdown";
import Button from "@/components/ui/Button";
import Floating from "@/components/ui/Floating";
import type { Align } from "@/lib/converters/document";
import { insertsFor, markingFor } from "@/lib/converters/extras";
import { SLIDE_POINTS, fontLabel, fontsFor, headingLook, isStyledFormat, plainStyle, type FontKey, type OutputStyle } from "@/lib/converters/style";
import { applyLook, lookBetween, plainText, sliceRuns, type Look } from "@/lib/runs";
import { screenFont } from "@/lib/screenFonts";
import { cn } from "@/lib/utils";

const KINDS: Record<TextKind, string> = { text: "Text", title: "Title", heading: "Heading", subheading: "Subheading", bullets: "Bulleted list", numbers: "Numbered list", checklist: "Checklist", quote: "Quote" };
/** Each kind shown a little like itself. */
const KIND_LOOKS: Partial<Record<TextKind, CSSProperties>> = { title: { fontSize: "1.2rem", fontWeight: 700 }, heading: { fontSize: "1.05rem", fontWeight: 700 }, subheading: { fontWeight: 700 }, quote: { fontStyle: "italic" } };
type Mark = "bold" | "italic" | "underline" | "strike";
const MARKS: { mark: Mark; label: string; Icon: LucideIcon; command: string; key?: string }[] = [
  { mark: "bold", label: "Bold", Icon: Bold, command: "bold", key: "b" },
  { mark: "italic", label: "Italic", Icon: Italic, command: "italic", key: "i" },
  { mark: "underline", label: "Underline", Icon: Underline, command: "underline", key: "u" },
  { mark: "strike", label: "Strikethrough", Icon: Strikethrough, command: "strikeThrough" },
];
/** In points, as Word lists them. */
const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];
/** How far text can be from the size around it. */
const SCALES = [0.3, 8] as const;
const TYPED_LINK = "px-2.5 text-sm font-medium";
const COLORS = [
  ["#c0392b", "Red"],
  ["#c2570c", "Orange"],
  ["#8a6d00", "Mustard"],
  ["#1e7d46", "Green"],
  ["#0f6f78", "Teal"],
  ["#1f5fbf", "Blue"],
  ["#6b3fa0", "Purple"],
  ["#6b7280", "Gray"],
] as const;
const HIGHLIGHTS = [
  ["#fff3a3", "Yellow"],
  ["#c9f2c7", "Green"],
  ["#c5e4ff", "Blue"],
  ["#ffd1dc", "Pink"],
  ["#ffdcb0", "Orange"],
  ["#e4e4e7", "Gray"],
] as const;
const ALIGNS: { value: Align; Icon: LucideIcon }[] = [
  { value: "left", Icon: AlignLeft },
  { value: "center", Icon: AlignCenter },
  { value: "right", Icon: AlignRight },
];

/** What someone means by what they typed as a link. Null when it can't be one. */
export function toLink(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  if (/^(https?:\/\/|mailto:)./i.test(text)) return text;
  if (/^[^@/]+@[^@/]+\.[^@/]+$/.test(text)) return `mailto:${text}`;
  return /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text) || !text.includes(".") ? null : `https://${text}`;
}

/** The text last worked on. It is remembered while the bar itself has focus. */
interface Spot {
  field: HTMLElement;
  from: number;
  to: number;
}

function BarButton({ label, Icon, pressed, expanded, disabled, onClick, children }: { label: string; Icon: LucideIcon; pressed?: boolean; expanded?: boolean; disabled?: boolean; onClick: () => void; /** Words next to the icon, for what is hard to guess from it. */ children?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onClick}
      className={cn("inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md text-ink enabled:hover:bg-hover disabled:opacity-35", children ? TYPED_LINK : "w-9", (pressed || expanded) && "bg-ember-soft text-ember-deep")}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {children}
    </button>
  );
}

/** Changes how the selected text, or the paragraph with the cursor in it, looks. */
export default function EditorBar({ sections, format, style, dispatch }: { sections: DraftSection[]; format: string; /** Null for plain output. */ style: OutputStyle | null; dispatch: Dispatch<DraftAction> }) {
  const marking = markingFor(format);
  const kinds = insertsFor(format).filter((kind): kind is TextKind => kind in KINDS);
  const spot = useRef<Spot | null>(null);
  const [blockId, setBlockId] = useState<number | null>(null);
  const [look, setLook] = useState<Look>({});
  const [open, setOpen] = useState<"color" | "highlight" | "link" | null>(null);
  /** The link the cursor is in, and whether any text is selected. */
  const [link, setLink] = useState<HTMLElement | null>(null);
  const [selecting, setSelecting] = useState(false);
  const linkAnchor = useMemo(() => ({ current: link }), [link]);

  const section = sections.findIndex((s) => s.blocks.some((b) => b.id === blockId));
  const found = sections[section]?.blocks.find((b) => b.id === blockId);
  const block: DraftText | undefined = found && hasText(found) ? found : undefined;
  const target = { section, block: blockId ?? 0 };

  const readSpot = useEffectEvent(() => {
    const active = document.activeElement;
    const field = active instanceof HTMLElement ? active.closest<HTMLElement>("main [data-block]") : null;
    if (!field) {
      // In a table or a title there is nothing to format. In the bar and the sidebar, what was selected still counts.
      if (active?.closest("main")) {
        spot.current = null;
        setBlockId(null);
        setLink(null);
      }
      return;
    }
    const at = selectionIn(field);
    if (!at) return;
    spot.current = { field, ...at };
    const inside = window.getSelection()?.anchorNode?.parentElement?.closest<HTMLElement>("[data-href]");
    setLink(at.from === at.to && inside && field.contains(inside) ? inside : null);
    setSelecting(at.from !== at.to);
    setBlockId(Number(field.dataset.block));
    const next = lookBetween(toRuns(field), at.from, at.to);
    setLook((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
  });
  useEffect(() => {
    const onChange = () => readSpot();
    document.addEventListener("selectionchange", onChange);
    document.addEventListener("focusin", onChange);
    return () => {
      document.removeEventListener("selectionchange", onChange);
      document.removeEventListener("focusin", onChange);
    };
  }, []);

  /** The field as it is now, since undo and the like draw it again. */
  function current(): Spot | null {
    const last = spot.current;
    if (!last) return null;
    if (last.field.isConnected) return last;
    const field = document.querySelector<HTMLElement>(`main [data-block="${blockId}"]`);
    return field ? { ...last, field } : null;
  }

  /** Changes the selection, or all of the text when nothing is selected. */
  function apply(change: Look, { range, refocus }: { range?: { from: number; to: number }; refocus?: boolean } = {}) {
    const now = current();
    if (!now) return;
    const { field } = now;
    const runs = toRuns(field);
    const all = plainText(runs).length;
    const { from, to } = range ?? (now.from === now.to ? { from: 0, to: all } : now);
    const focused = refocus || document.activeElement === field;
    // A step of its own to undo.
    dispatch({ type: "pause" });
    rewrite(field, applyLook(runs, from, to, change));
    dispatch({ type: "pause" });
    spot.current = { field, from: now.from, to: now.to };
    if (focused) selectIn(field, now.from, now.to);
    setLook(lookBetween(toRuns(field), now.from, now.to));
  }

  /** Puts a new link where the cursor is, without touching the text around it. */
  function insertLink(text: string, href: string) {
    const now = current();
    if (!now) return;
    const { field, from, to } = now;
    const runs = toRuns(field);
    const added = { ...lookBetween(runs, from, to), text, href };
    dispatch({ type: "pause" });
    rewrite(field, [...sliceRuns(runs, 0, from), added, ...sliceRuns(runs, to)]);
    dispatch({ type: "pause" });
    selectIn(field, from + text.length);
  }
  function removeLink() {
    apply({ href: undefined }, { range: linkAround(current()), refocus: true });
    setOpen(null);
    setLink(null);
  }

  function toggle(mark: Mark) {
    const now = current();
    if (!now) return;
    const on = look[mark];
    if (now.from === now.to && document.activeElement === now.field && block?.type !== "heading") {
      // Nothing selected: what is typed next gets it.
      document.execCommand(MARKS.find((m) => m.mark === mark)!.command);
      setLook((was) => ({ ...was, [mark]: on ? undefined : true }));
      return;
    }
    apply({ [mark]: on ? undefined : true });
  }

  const onShortcut = useEffectEvent((e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    const inText = (document.activeElement as HTMLElement | null)?.closest("main [data-block]");
    if (e.key.toLowerCase() === "k" && inText && marking !== "none") {
      e.preventDefault();
      setLink(null);
      setOpen("link");
      return;
    }
    const found = MARKS.find((m) => m.key === e.key.toLowerCase());
    if (!found || !inText) return;
    e.preventDefault();
    if (marking === "full" || (marking === "basic" && found.mark !== "underline")) toggle(found.mark);
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onShortcut(e);
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, []);

  const off = !block;
  const marks = marking === "none" ? [] : marking === "basic" ? MARKS.filter((m) => m.mark !== "underline") : MARKS;
  const canAlign = block && block.type !== "item" && !(block.type === "paragraph" && block.pre);
  const align = (block && block.type !== "item" && block.align) || "left";
  const swatches = open === "color" ? COLORS : HIGHLIGHTS;
  // What the style gives this text, which a change is measured against.
  const level = block?.type === "heading" ? headingLook(format, style, block.level) : null;
  const base = {
    font: level?.font ?? (style ?? plainStyle(format)).font,
    points: level?.points ?? (format === "pptx" ? SLIDE_POINTS.text : (style ?? plainStyle(format)).fontSize),
  };
  const points = Math.round(base.points * (look.size ?? 1) * 2) / 2;
  const sizes = [...new Set([...SIZES.filter((size) => size / base.points >= SCALES[0] && size / base.points <= SCALES[1]), points])].sort((a, b) => a - b);
  const openColor = open === "color" || open === "highlight" ? open : null;

  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      // Keeps the selection while a button is clicked.
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest("input, a")) e.preventDefault();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(null);
      }}
      className="border-t border-line"
    >
      <div className="scrollbar-none flex items-center gap-0.5 overflow-x-auto px-3 py-1 sm:px-5">
        <Dropdown
          size="sm"
          label="Kind of text"
          disabled={off}
          value={block ? kindOf(block) : "text"}
          options={kinds.map((kind) => ({ value: kind, label: KINDS[kind], style: KIND_LOOKS[kind] }))}
          onChange={(kind) => dispatch({ type: "become", ...target, kind, at: current()?.to })}
          className="mr-1 w-36 shrink-0"
        />
        {marks.map(({ mark, label, Icon }) => (
          // Headings in a style are bold already.
          <BarButton key={mark} label={label} Icon={Icon} pressed={!off && !!look[mark]} disabled={off || (mark === "bold" && !!level?.bold)} onClick={() => toggle(mark)} />
        ))}
        {marking !== "none" ? (
          <BarButton label="Link" Icon={Link2} expanded={open === "link"} disabled={off} onClick={() => setOpen(open === "link" ? null : "link")}>
            Link
          </BarButton>
        ) : null}
        {marking === "full" && isStyledFormat(format) ? (
          <>
            <Dropdown<FontKey>
              size="sm"
              label="Font"
              disabled={off}
              value={look.font ?? base.font}
              options={[...new Set([base.font, ...fontsFor(format)])].map((font) => ({ value: font, label: fontLabel(font, format), style: { fontFamily: screenFont(font) } }))}
              onChange={(font) => apply({ font: font === base.font ? undefined : font }, { refocus: true })}
              className="mx-1 w-40 shrink-0"
            />
            <Dropdown
              size="sm"
              label="Text size"
              disabled={off}
              value={String(points)}
              options={sizes.map((size) => ({ value: String(size), label: String(size) }))}
              onChange={(size) => apply({ size: Number(size) === base.points ? undefined : Math.round((Number(size) / base.points) * 1e4) / 1e4 }, { refocus: true })}
              className="mr-1 w-18 shrink-0"
            />
            <BarButton label="Text color" Icon={Baseline} expanded={open === "color"} disabled={off} onClick={() => setOpen(open === "color" ? null : "color")} />
            <BarButton label="Highlight" Icon={Highlighter} expanded={open === "highlight"} disabled={off} onClick={() => setOpen(open === "highlight" ? null : "highlight")} />
          </>
        ) : null}
        {marking === "full" ? (
          <>
            <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-line" />
            {ALIGNS.map(({ value, Icon }) => (
              <BarButton key={value} label={`Align ${value}`} Icon={Icon} pressed={canAlign ? align === value : false} disabled={!canAlign} onClick={() => dispatch({ type: "align", ...target, align: value })} />
            ))}
          </>
        ) : null}
        <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-line" />
        <BarButton label="Move list item out" Icon={IndentDecrease} disabled={block?.type !== "item" || block.depth === 0} onClick={() => dispatch({ type: "indent", ...target, by: -1 })} />
        <BarButton label="Move list item in" Icon={IndentIncrease} disabled={block?.type !== "item" || block.depth >= MAX_DEPTH} onClick={() => dispatch({ type: "indent", ...target, by: 1 })} />
        {off ? <p className="ml-2 shrink-0 text-sm text-ink-muted">Click some text to format it.</p> : null}
      </div>

      {openColor && !off ? (
        <div role="group" aria-label={openColor === "color" ? "Text colors" : "Highlight colors"} className="flex flex-wrap items-center gap-1.5 border-t border-line px-3 py-2 sm:px-5">
          <Button size="sm" variant="secondary" className="min-h-8 px-2.5" onClick={() => apply({ [openColor]: undefined })}>
            None
          </Button>
          {swatches.map(([hex, label]) => (
            <button
              key={hex}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={look[openColor] === hex}
              onClick={() => apply({ [openColor]: hex })}
              className="h-8 w-8 rounded-md border border-line-strong aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-ember-deep"
              style={{ background: hex }}
            />
          ))}
          <ColorPicker
            // Once per drag, or each step of it would be one to undo.
            settled
            label="Another color"
            value={look[openColor] ?? (openColor === "color" ? "#1f2937" : "#ffff00")}
            onChange={(hex) => apply({ [openColor]: hex })}
            className="h-8 w-9 rounded-md"
          />
        </div>
      ) : open === "link" && !off ? (
        <LinkRow
          key={`${blockId}-${look.href ?? ""}`}
          href={look.href}
          asksText={!selecting && !look.href}
          onRemove={removeLink}
          onApply={(href, text) => {
            const now = current();
            if (!selecting && !look.href) insertLink(text, href);
            else apply({ href }, { range: now && now.from === now.to ? linkAround(now) : undefined, refocus: true });
            setOpen(null);
          }}
        />
      ) : null}

      {link?.isConnected && look.href && open !== "link" && !off ? (
        <Floating key={look.href} anchor={linkAnchor} onDismiss={() => setLink(null)} role="group" aria-label="Link" onMouseDown={(e) => e.preventDefault()} className="flex items-center gap-1 p-1 text-sm">
          <a href={look.href} target="_blank" rel="noopener noreferrer" title={look.href} className="flex min-h-9 max-w-64 min-w-0 items-center gap-1.5 rounded-md px-2.5 font-medium text-ember-deep underline underline-offset-3 hover:bg-hover">
            <span className="truncate">{look.href.replace(/^(https?:\/\/|mailto:)/, "")}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <BarButton label="Change link" Icon={Pencil} onClick={() => setOpen("link")} />
          <BarButton label="Remove link" Icon={Unlink} onClick={removeLink} />
        </Floating>
      ) : null}
    </div>
  );
}

/** All of the link the cursor is in, so it can be changed without selecting it. */
function linkAround(spot: Spot | null): { from: number; to: number } | undefined {
  if (!spot || spot.from !== spot.to) return undefined;
  let at = 0;
  let found: { from: number; to: number; href?: string } | undefined;
  for (const run of toRuns(spot.field)) {
    const end = at + run.text.length;
    if (found && found.to === at && found.href === run.href) found.to = end;
    else if (found && spot.from <= found.to) break;
    else found = { from: at, to: end, href: run.href };
    at = end;
  }
  return found;
}

const LINK_FIELD = "min-h-9 min-w-0 flex-1 basis-44 rounded-md border border-line-strong bg-surface-elevated px-2.5 text-base text-ink placeholder:text-ink-muted focus:outline-2 focus:outline-ember-deep sm:max-w-xs sm:text-sm";

function LinkRow({ href, asksText, onApply, onRemove }: { href?: string; /** Nothing is selected to turn into the link. */ asksText: boolean; onApply: (href: string, text: string) => void; onRemove: () => void }) {
  const [text, setText] = useState(href ?? "");
  const [words, setWords] = useState("");
  const [error, setError] = useState(false);
  function submit(e: FormEvent) {
    e.preventDefault();
    const link = toLink(text);
    if (link) onApply(link, words.trim() || text.trim());
    else setError(true);
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2 sm:px-5">
      <input
        ref={(node) => {
          if (node && !node.dataset.focused) {
            node.dataset.focused = "true";
            node.focus();
          }
        }}
        aria-label="Link address"
        aria-invalid={error || undefined}
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="example.com or name@example.com"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError(false);
        }}
        className={LINK_FIELD}
      />
      {asksText ? <input aria-label="Text to show" placeholder="Text to show (optional)" value={words} onChange={(e) => setWords(e.target.value)} className={LINK_FIELD} /> : null}
      <Button size="sm" type="submit" className="min-h-9">
        {href ? "Change link" : "Add link"}
      </Button>
      {href ? (
        <Button size="sm" variant="secondary" className="min-h-9" onClick={onRemove}>
          Remove link
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="basis-full text-sm text-danger">
          That doesn’t look like a web or email address.
        </p>
      ) : null}
    </form>
  );
}
