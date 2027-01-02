"use client";

import { useEffect, useRef, useState, type Dispatch, type KeyboardEvent } from "react";
import {
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  PenLine,
  SeparatorHorizontal,
  Table2,
  TextQuote,
  Type,
  X,
  type LucideIcon,
} from "lucide-react";
import { textOf, type DraftAction, type NewBlock } from "@/components/preview/draft";
import { useEditor, type Place } from "@/components/preview/editorContext";
import { selectIn } from "@/components/preview/richText";
import SignaturePad from "@/components/preview/SignaturePad";
import { insertsFor, type Insert } from "@/lib/converters/extras";

export const INSERTS: Record<Insert, { label: string; Icon: LucideIcon }> = {
  text: { label: "Text", Icon: Type },
  title: { label: "Title", Icon: Heading1 },
  heading: { label: "Heading", Icon: Heading2 },
  subheading: { label: "Subheading", Icon: Heading3 },
  image: { label: "Picture", Icon: ImagePlus },
  table: { label: "Table", Icon: Table2 },
  bullets: { label: "Bulleted list", Icon: List },
  numbers: { label: "Numbered list", Icon: ListOrdered },
  checklist: { label: "Checklist", Icon: ListChecks },
  quote: { label: "Quote", Icon: TextQuote },
  rule: { label: "Divider line", Icon: Minus },
  break: { label: "New page", Icon: SeparatorHorizontal },
  signature: { label: "Signature", Icon: PenLine },
};

function newBlock(kind: Exclude<Insert, "image" | "signature">): NewBlock {
  if (kind === "rule" || kind === "break") return { type: kind };
  if (kind === "table") return { type: "table", rows: Array.from({ length: 3 }, () => ["", "", ""]) };
  return textOf(kind);
}

/** Everything that can go in here, laid out in the page where it will land. */
export default function InsertPanel({ place, dispatch }: { place: Place; dispatch: Dispatch<DraftAction> }) {
  const { format, setInsertAt, addPictures, addSignature } = useEditor();
  const [signing, setSigning] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const files = useRef<HTMLInputElement>(null);

  /** Closes, with the cursor back in the line it was opened from. */
  function close(typed = "") {
    setInsertAt(null);
    const field = document.querySelector<HTMLElement>(`main [data-block="${place.block}"]`);
    if (!field) return;
    selectIn(field, Infinity);
    if (typed) document.execCommand("insertText", false, typed);
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") return close();
    if (signing) return;
    // Someone who wanted a slash presses it again.
    if (e.key === "/" && place.replace) {
      e.preventDefault();
      return close("/");
    }
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const choices = [...(root.current?.querySelectorAll<HTMLElement>("[data-choice]") ?? [])];
    const at = choices.indexOf(document.activeElement as HTMLElement);
    if (!by || at < 0) return;
    e.preventDefault();
    choices[(at + by + choices.length) % choices.length]!.focus();
  }

  useEffect(() => {
    root.current?.querySelector<HTMLElement>("[data-choice]")?.focus({ preventScroll: true });
    root.current?.scrollIntoView({ block: "nearest" });
  }, []);

  function choose(kind: Insert) {
    if (kind === "image") return files.current?.click();
    if (kind === "signature") return setSigning(true);
    dispatch({ type: "insert", ...place, blocks: [newBlock(kind)] });
    setInsertAt(null);
  }

  return (
    <div
      ref={root}
      role="group"
      aria-label="Add to the document"
      data-panel={place.block ?? undefined}
      onKeyDown={onKeyDown}
      className="my-3 cursor-default scroll-mt-[calc(var(--editor-top,0px)+1rem)] scroll-mb-4 rounded-xl border border-line-strong bg-surface-elevated p-2 font-sans text-base leading-normal text-ink"
    >
      <div className="mb-1 flex items-center justify-between pl-2">
        <p className="text-sm font-medium text-ink-muted">{signing ? "Your signature" : "What do you want to add?"}</p>
        <button type="button" aria-label="Close" onClick={() => close()} className="order-last grid h-9 w-9 place-items-center rounded-md text-ink-muted hover:bg-hover hover:text-ink">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {signing ? (
        <SignaturePad
          onCancel={() => setSigning(false)}
          onDone={async (drawing) => {
            await addSignature(drawing, place);
            setInsertAt(null);
          }}
        />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-1">
          {insertsFor(format).map((kind) => {
            const { label, Icon } = INSERTS[kind];
            return (
              <button key={kind} type="button" data-choice="" onClick={() => choose(kind)} className="flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-medium text-ink hover:bg-hover">
                <Icon className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                {kind === "break" && format === "pptx" ? "New slide" : label}
              </button>
            );
          })}
        </div>
      )}
      <input
        ref={files}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Choose pictures"
        onChange={async (e) => {
          const chosen = [...(e.target.files ?? [])];
          e.target.value = "";
          if (!chosen.length) return;
          await addPictures(chosen, place);
          setInsertAt(null);
        }}
      />
    </div>
  );
}
