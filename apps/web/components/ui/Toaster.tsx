"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import {
  dismissToast,
  getServerSnapshot,
  getSnapshot,
  subscribe,
  type ToastItem,
  type ToastVariant,
} from "@/lib/toast";
import { cn } from "@/lib/utils";

const ICONS: Record<ToastVariant, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
};

const STYLES: Record<ToastVariant, string> = {
  success: "text-success",
  error: "text-danger",
  info: "text-ink-muted",
};

/** Must match .toast-out's animation-duration in globals.css. */
const EXIT_MS = 180;

interface DisplayItem extends ToastItem {
  leaving?: boolean;
}

/**
 * Renders whatever's in lib/toast.ts's store. Mount once, high up — it's a
 * fixed-position region, mounted by both the marketing and the app layout.
 *
 * The store drops a toast the instant it expires, with no "about to leave"
 * state of its own — animating that departure is purely a rendering concern,
 * so it's handled here: a toast id that disappears from the store is kept
 * around locally for one more animation frame, marked `leaving`, so
 * .toast-out gets a chance to actually play before the DOM node is removed.
 */
export default function Toaster() {
  const toasts = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [display, setDisplay] = useState<DisplayItem[]>([]);
  const exitTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  // Derived state, computed during render rather than in an effect — the
  // "adjusting state when a value changes" pattern React itself recommends
  // over an effect for this, since it's plain synchronization with no real
  // side effect involved (unlike the timers below, which are one). `toasts`
  // is a new array only when the store's contents actually changed, so this
  // only runs on a real change, not every render.
  const [syncedToasts, setSyncedToasts] = useState(toasts);
  if (toasts !== syncedToasts) {
    setSyncedToasts(toasts);
    const liveIds = new Set(toasts.map((t) => t.id));
    setDisplay((prev) => {
      const prevIds = new Set(prev.map((t) => t.id));
      // New toasts join at the front — the stack lives at the top of the
      // screen, so the newest one entering should appear above the rest.
      const additions = toasts.filter((t) => !prevIds.has(t.id));
      return [...additions, ...prev].map((t) =>
        liveIds.has(t.id) ? t : { ...t, leaving: true }
      );
    });
  }

  useEffect(() => {
    for (const t of display) {
      if (t.leaving && !exitTimers.current.has(t.id)) {
        const timer = setTimeout(() => {
          setDisplay((prev) => prev.filter((x) => x.id !== t.id));
          exitTimers.current.delete(t.id);
        }, EXIT_MS);
        exitTimers.current.set(t.id, timer);
      }
    }
  }, [display]);

  // Clear any pending exit timers on unmount, so a delayed setDisplay never
  // fires against an unmounted Toaster.
  useEffect(() => {
    const timers = exitTimers.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  // Rendered in place rather than through a portal: a portal in the very
  // first client render has no server markup to match, which React reports as
  // a hydration mismatch and answers by re-rendering the whole page. The
  // region stays mounted while empty so screen readers announce what's added.
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-4 z-[100] flex flex-col items-center gap-2 px-4 sm:top-6 sm:items-end sm:px-6">
      {display.map((t) => {
        const Icon = ICONS[t.variant];
        return (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border border-line-strong bg-surface-elevated px-4 py-3 text-sm text-ink shadow-lg",
              t.leaving ? "toast-out" : "toast-in"
            )}
          >
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", STYLES[t.variant])} aria-hidden="true" />
            <p className="min-w-0 flex-1">{t.message}</p>
            <button
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss"
              className="-my-1 -mr-2 grid h-7 w-7 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-hover hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
