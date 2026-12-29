"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MenuItem {
  label: string;
  Icon?: LucideIcon;
  href?: string;
  onSelect?: () => void;
  danger?: boolean;
}

/** A button that opens a short list of links and actions, with arrow-key support. */
export default function Menu({
  label,
  trigger,
  triggerClassName,
  header,
  items,
  align = "right",
  side = "bottom",
  className,
}: {
  /** Accessible name for the trigger. */
  label: string;
  trigger: ReactNode;
  triggerClassName?: string;
  header?: ReactNode;
  items: MenuItem[];
  align?: "left" | "right";
  side?: "top" | "bottom";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Tab") return setOpen(false);
    if (e.key === "Escape") {
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    const nodes = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const current = nodes.indexOf(document.activeElement as HTMLElement);
    const next = {
      ArrowDown: (current + 1) % nodes.length,
      ArrowUp: (current - 1 + nodes.length) % nodes.length,
      Home: 0,
      End: nodes.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    nodes[next]?.focus();
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open ? (
        <div
          className={cn(
            "pop-in absolute z-30 w-max max-w-64 min-w-44 rounded-xl border border-line bg-surface-elevated p-1.5 shadow-lg",
            align === "right" ? "right-0" : "left-0",
            side === "bottom" ? "top-[calc(100%+6px)] origin-top" : "bottom-[calc(100%+6px)] origin-bottom"
          )}
        >
          {header}
          <div ref={listRef} role="menu" aria-label={label} onKeyDown={handleKeyDown}>
            {items.map(({ label: itemLabel, Icon, href, onSelect, danger }) => {
              const itemClass = cn(
                "flex min-h-10 w-full items-center gap-2.5 rounded-md px-3 text-left text-sm font-medium transition-colors",
                danger ? "text-danger hover:bg-danger-soft" : "text-ink hover:bg-hover"
              );
              const content = (
                <>
                  {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
                  {itemLabel}
                </>
              );
              return href ? (
                <Link
                  key={itemLabel}
                  href={href}
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => setOpen(false)}
                  className={itemClass}
                >
                  {content}
                </Link>
              ) : (
                <button
                  key={itemLabel}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => {
                    // Focus goes back first, so a dialog opened by onSelect
                    // has somewhere real to return it to when it closes.
                    triggerRef.current?.focus();
                    setOpen(false);
                    onSelect?.();
                  }}
                  className={itemClass}
                >
                  {content}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
