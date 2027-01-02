"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type HTMLAttributes, type RefObject } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

const GAP = 6;
/** Space kept to the edges of the window. */
const EDGE = 8;

/**
 * A panel next to the control that opened it. It is drawn over the whole page,
 * so toolbars and sidebars that scroll can't cut it off, and it opens upwards
 * when there is more room there. Mount it only while it is open.
 */
export default function Floating({
  anchor,
  onDismiss,
  matchWidth = false,
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  anchor: RefObject<HTMLElement | null>;
  /** A press outside, or the control scrolling out of sight. */
  onDismiss: () => void;
  /** At least as wide as the control. */
  matchWidth?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number; maxHeight: number; minWidth?: number } | null>(null);
  const dismiss = useEffectEvent(onDismiss);

  useLayoutEffect(() => {
    const control = anchor.current;
    const node = panel.current;
    if (!control || !node) return;
    function update() {
      const box = control!.getBoundingClientRect();
      const { clientWidth: width, clientHeight: height } = document.documentElement;
      if (box.bottom < 0 || box.top > height) return dismiss();
      const below = height - box.bottom - GAP - EDGE;
      const above = box.top - GAP - EDGE;
      const up = below < Math.min(node!.scrollHeight, 352) && above > below;
      const minWidth = matchWidth ? box.width : undefined;
      const left = Math.max(EDGE, Math.min(box.left, width - Math.max(node!.offsetWidth, minWidth ?? 0) - EDGE));
      setPlace({ left, ...(up ? { bottom: height - box.top + GAP } : { top: box.bottom + GAP }), maxHeight: Math.max(up ? above : below, 120), minWidth });
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    window.addEventListener("resize", update);
    // Captured, since it may be a sidebar that scrolls and not the page.
    const onScroll = (e: Event) => {
      if (!node.contains(e.target as Node)) update();
    };
    document.addEventListener("scroll", onScroll, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [anchor, matchWidth]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) dismiss();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [anchor]);

  return createPortal(
    <div
      ref={panel}
      {...props}
      // See-through until it has its place, not hidden, since hidden things can't take focus.
      style={{ left: 0, top: place ? undefined : 0, ...place, opacity: place ? undefined : 0 }}
      className={cn(
        "fixed z-[60] max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface-elevated font-sans text-ink shadow-lg",
        place && "pop-in",
        place?.bottom === undefined ? "origin-top" : "origin-bottom",
        className
      )}
    >
      {children}
    </div>,
    document.body
  );
}
