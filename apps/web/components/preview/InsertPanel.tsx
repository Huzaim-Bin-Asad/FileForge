"use client";

import { useEffect, useRef, useState, type Dispatch } from "react";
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
import SignaturePad from "@/components/preview/SignaturePad";
import { insertsFor, type Insert } from "@/lib/converters/extras";

const INSERTS: Record<Insert, { label: string; Icon: LucideIcon }> = {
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

  useEffect(() => {
    root.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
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
      onKeyDown={(e) => {
        if (e.key === "Escape") setInsertAt(null);
      }}
      className="my-3 scroll-mt-[calc(var(--editor-top,0px)+1rem)] scroll-mb-4 rounded-xl border border-line-strong bg-surface-elevated p-2 font-sans text-base leading-normal text-ink"
    >
      <div className="mb-1 flex items-center justify-between pl-2">
        <p className="text-sm font-medium text-ink-muted">{signing ? "Your signature" : "What do you want to add?"}</p>
        <button type="button" aria-label="Close" onClick={() => setInsertAt(null)} className="order-last grid h-9 w-9 place-items-center rounded-md text-ink-muted hover:bg-hover hover:text-ink">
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
              <button key={kind} type="button" onClick={() => choose(kind)} className="flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-medium text-ink hover:bg-hover">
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
