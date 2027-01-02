"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import HexField from "@/components/settings/HexField";
import Floating from "@/components/ui/Floating";
import { hexToHsv, hsvToHex, sixDigits, type Hsv } from "@/lib/color";
import { cn } from "@/lib/utils";

const PRESETS = ["#111827", "#6b7280", "#ffffff", "#c0392b", "#c2570c", "#f2b705", "#1e7d46", "#0f6f78", "#1f5fbf", "#6b3fa0"];
const clamp = (n: number, max = 1) => Math.min(Math.max(n, 0), max);
const THUMB = "pointer-events-none absolute h-4.5 w-4.5 -translate-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.45)]";
const AREA = "relative cursor-pointer touch-none outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-deep";

/** A swatch that opens a color picker in the app's own look. */
export default function ColorPicker({
  label,
  value,
  onChange,
  settled = false,
  className,
}: {
  label: string;
  /** As #rrggbb. */
  value: string;
  onChange: (hex: string) => void;
  /** Report a drag once, when it ends, instead of all the way. */
  settled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  // Kept beside the hex code, which can't hold the hue of a gray or the shade of black.
  const [draft, setDraft] = useState<{ hsv: Hsv; hex: string } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const current = sixDigits(value);
  const hsv = draft && (dragging || draft.hex === current) ? draft.hsv : hexToHsv(current);
  const hex = hsvToHex(hsv);

  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>('[role="slider"]')?.focus({ preventScroll: true });
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function pick(change: Partial<Hsv>, report = true) {
    const next = { ...hsv, ...change };
    const nextHex = hsvToHex(next);
    setDraft({ hsv: next, hex: nextHex });
    if (report && nextHex !== current) onChange(nextHex);
  }
  /** Follows the pointer over an area, from 0 to 1 each way. */
  function follow(read: (x: number, y: number) => Partial<Hsv>) {
    const at = (e: PointerEvent<HTMLElement>) => {
      const box = e.currentTarget.getBoundingClientRect();
      return read(clamp((e.clientX - box.left) / box.width), clamp((e.clientY - box.top) / box.height));
    };
    return {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus({ preventScroll: true });
        setDragging(true);
        pick(at(e), !settled);
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        if (dragging) pick(at(e), !settled);
      },
      onPointerUp(e: PointerEvent<HTMLElement>) {
        if (!dragging) return;
        setDragging(false);
        pick(at(e));
      },
      onPointerCancel: () => setDragging(false),
    };
  }
  function onArrows(e: KeyboardEvent, moves: Record<string, () => Partial<Hsv>>) {
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    pick(move());
  }
  const step = (e: KeyboardEvent) => (e.shiftKey ? 0.1 : 0.02);

  return (
    <div className={cn("shrink-0", className)}>
      <button
        ref={trigger}
        type="button"
        aria-label={`${label}, ${value}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="block h-full w-full cursor-pointer rounded-[inherit] border border-line-strong bg-surface-elevated p-1"
      >
        <span className="block h-full w-full rounded-[3px] ring-1 ring-black/15 ring-inset" style={{ background: value }} />
      </button>
      {open ? (
        <Floating
          anchor={trigger}
          onDismiss={() => setOpen(false)}
          role="dialog"
          aria-label={label}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            close();
          }}
          className="w-60 p-3"
        >
          <div ref={panel} className="space-y-3">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Shade"
              aria-roledescription="two-way slider"
              aria-valuenow={Math.round(hsv.s * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuetext={`Saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%`}
              {...follow((x, y) => ({ s: x, v: 1 - y }))}
              onKeyDown={(e) =>
                onArrows(e, {
                  ArrowLeft: () => ({ s: clamp(hsv.s - step(e)) }),
                  ArrowRight: () => ({ s: clamp(hsv.s + step(e)) }),
                  ArrowUp: () => ({ v: clamp(hsv.v + step(e)) }),
                  ArrowDown: () => ({ v: clamp(hsv.v - step(e)) }),
                })
              }
              className={cn(AREA, "h-36 rounded-lg")}
              style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))` }}
            >
              <span className={THUMB} style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} />
            </div>
            <div
              role="slider"
              tabIndex={0}
              aria-label="Hue"
              aria-valuenow={Math.round(hsv.h)}
              aria-valuemin={0}
              aria-valuemax={360}
              {...follow((x) => ({ h: x * 360 }))}
              onKeyDown={(e) =>
                onArrows(e, {
                  ArrowLeft: () => ({ h: clamp(hsv.h - step(e) * 100, 360) }),
                  ArrowDown: () => ({ h: clamp(hsv.h - step(e) * 100, 360) }),
                  ArrowRight: () => ({ h: clamp(hsv.h + step(e) * 100, 360) }),
                  ArrowUp: () => ({ h: clamp(hsv.h + step(e) * 100, 360) }),
                })
              }
              className={cn(AREA, "h-4 rounded-full after:absolute after:-inset-y-1.5 after:inset-x-0")}
              style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
            >
              <span className={cn(THUMB, "top-1/2")} style={{ left: `${(hsv.h / 360) * 100}%`, background: `hsl(${hsv.h} 100% 50%)` }} />
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-label={preset}
                  aria-pressed={preset === current}
                  onClick={() => onChange(preset)}
                  className="h-7 cursor-pointer rounded-md border border-line-strong aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-ember-deep"
                  style={{ background: preset }}
                />
              ))}
            </div>
            <div className="flex">
              <HexField label={`${label} code`} value={dragging ? hex : value} onChange={(typed) => onChange(sixDigits(typed))} />
            </div>
          </div>
        </Floating>
      ) : null}
    </div>
  );
}
