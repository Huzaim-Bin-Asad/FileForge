"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AlignCenter, AlignLeft, AlignRight, ImagePlus } from "lucide-react";
import type { DraftImage } from "@/components/preview/draft";
import { BlockFrame, type BlockPosition } from "@/components/preview/blockTools";
import { useEditor } from "@/components/preview/editorContext";
import type { Align } from "@/lib/converters/document";
import { cn } from "@/lib/utils";

const PLACES: { value: Align; label: string; Icon: typeof AlignLeft }[] = [
  { value: "left", label: "left", Icon: AlignLeft },
  { value: "center", label: "center", Icon: AlignCenter },
  { value: "right", label: "right", Icon: AlignRight },
];
const FIELD = "min-h-9 w-full rounded-md border border-line-strong bg-surface-elevated px-2.5 text-base text-ink sm:text-sm focus:outline-2 focus:outline-ember-deep";

/** A picture, with its settings under it while it has focus. */
export default function ImageBlock(position: BlockPosition & { block: DraftImage }) {
  const { block, section, name, dispatch } = position;
  const { assets, replacePicture } = useEditor();
  const file = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const asset = assets.get(block.image);

  // Closing moves what is below. Doing that while a button there is being pressed would lose the click.
  useEffect(() => {
    if (!open) return;
    let pressing = false;
    const outside = () => !root.current?.contains(document.activeElement);
    const onDown = () => (pressing = true);
    const onUp = () => {
      pressing = false;
      window.setTimeout(() => {
        if (outside()) setOpen(false);
      });
    };
    const onFocus = () => {
      if (!pressing && outside()) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open]);

  const change = (next: Partial<DraftImage>) => dispatch({ type: "image", section, block: block.id, change: next });
  const pause = () => dispatch({ type: "pause" });
  return (
    <BlockFrame
      {...position}
      focusable
      className="my-[0.8em]"
      onFocus={(e) => {
        root.current = e.currentTarget;
        setOpen(true);
      }}
    >
      <figure style={{ textAlign: block.align }}>
        {asset ? (
          // eslint-disable-next-line @next/next/no-img-element -- it only exists in this browser
          <img src={asset.url} alt={block.alt} width={asset.width} height={asset.height} draggable={false} className="inline-block h-auto" style={{ width: `${block.width}%` }} />
        ) : (
          <p className="border border-dashed border-current p-4 font-sans text-sm">This picture is no longer in your browser. Choose it again with Replace, or remove it.</p>
        )}
        {block.caption ? <figcaption className="mt-1 text-[0.9em] italic">{block.caption}</figcaption> : null}
      </figure>
      <div hidden={!open} className="mt-2 grid gap-2 rounded-lg border border-line bg-surface-elevated p-2.5 font-sans text-sm leading-normal text-ink sm:grid-cols-2 [&[hidden]]:hidden">
        <label className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-ink-muted">Size</span>
          <input type="range" min={10} max={100} step={5} value={block.width} aria-label={`Size of ${name}`} aria-valuetext={`${block.width}% of the page`} onChange={(e) => change({ width: Number(e.target.value) })} onBlur={pause} className="slider min-w-0 flex-1" style={{ "--fill": `${((block.width - 10) / 90) * 100}%` } as CSSProperties} />
          <span className="w-10 text-right tabular-nums">{block.width}%</span>
        </label>
        <div className="flex items-center gap-1">
          {PLACES.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              aria-label={`Align ${label}`}
              aria-pressed={block.align === value}
              title={`Align ${label}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => change({ align: value })}
              className={cn("grid h-9 w-9 place-items-center rounded-md hover:bg-hover", block.align === value && "bg-ember-soft text-ember-deep")}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </button>
          ))}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => file.current?.click()} className="ml-auto flex min-h-9 items-center gap-1.5 rounded-md px-2.5 font-medium hover:bg-hover">
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            Replace
          </button>
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            aria-label={`Replace ${name}`}
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              e.target.value = "";
              if (chosen) void replacePicture(chosen, section, block.id);
            }}
          />
        </div>
        <label>
          <span className="mb-1 block text-ink-muted">Caption</span>
          <input value={block.caption} maxLength={1000} onChange={(e) => change({ caption: e.target.value })} onBlur={pause} className={FIELD} />
        </label>
        <label>
          <span className="mb-1 block text-ink-muted">Description for people who can’t see it</span>
          <input value={block.alt} maxLength={500} onChange={(e) => change({ alt: e.target.value })} onBlur={pause} className={FIELD} />
        </label>
      </div>
    </BlockFrame>
  );
}
