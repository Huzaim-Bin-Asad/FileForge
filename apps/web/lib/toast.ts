/**
 * A tiny external store for toast notifications, same shape as
 * lib/convert/attemptsStore.ts — a module-level singleton read via
 * useSyncExternalStore, so any client component can call `toast.success(...)`
 * without needing a provider or being inside a particular tree. <Toaster />
 * (components/ui/Toaster.tsx) is the one place that renders whatever's here;
 * mount it once, high up (currently app/(app)/layout.tsx).
 */

export type ToastVariant = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  variant: ToastVariant;
  message: string;
}

const DEFAULT_DURATION_MS = 4000;

/**
 * useSyncExternalStore compares snapshots with Object.is. A fresh `[]` from
 * getServerSnapshot on every call looks like a change, so React re-renders
 * forever (and Toaster's render-time setState then hits "too many re-renders").
 * One cached empty list is the server snapshot and the idle client snapshot.
 */
const EMPTY_TOASTS: ToastItem[] = [];

let toasts: ToastItem[] = EMPTY_TOASTS;
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot(): ToastItem[] {
  return toasts;
}

/** SSR renders no toasts — there's nothing to show before the client hydrates. */
export function getServerSnapshot(): ToastItem[] {
  return EMPTY_TOASTS;
}

export function dismissToast(id: number) {
  const next = toasts.filter((t) => t.id !== id);
  toasts = next.length === 0 ? EMPTY_TOASTS : next;
  emit();
}

function push(variant: ToastVariant, message: string, durationMs: number): number {
  const id = nextId++;
  toasts = [...toasts, { id, variant, message }];
  emit();
  if (typeof window !== "undefined") {
    window.setTimeout(() => dismissToast(id), durationMs);
  }
  return id;
}

export const toast = {
  success: (message: string, durationMs = DEFAULT_DURATION_MS) => push("success", message, durationMs),
  error: (message: string, durationMs = DEFAULT_DURATION_MS) => push("error", message, durationMs),
  info: (message: string, durationMs = DEFAULT_DURATION_MS) => push("info", message, durationMs),
};
