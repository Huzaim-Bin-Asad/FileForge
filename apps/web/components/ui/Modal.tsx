"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { IconButton } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Constrain the panel width. Default "md". */
  size?: "sm" | "md" | "lg";
}

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export default function Modal({ open, ...rest }: ModalProps) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<Dialog {...rest} />, document.body);
}

/** Mounted only while open, so mount/unmount is exactly open/close. */
function Dialog({ onClose, title, description, children, size = "md" }: Omit<ModalProps, "open">) {
  const panelRef = useRef<HTMLDivElement>(null);
  const id = useId();

  // Move focus in on open, and hand it back to whatever opened the dialog.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    // An autoFocus field inside has already taken focus; leave it there.
    if (panel && !panel.contains(document.activeElement)) panel.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !panelRef.current) return;
    const items = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const current = document.activeElement;
    if (e.shiftKey && (current === first || current === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && current === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" onKeyDown={handleKeyDown}>
      <div className="fade-in absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-desc` : undefined}
        tabIndex={-1}
        className={cn(
          "modal-panel relative max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-xl border border-line bg-surface-elevated p-5 outline-none sm:rounded-xl sm:p-6",
          size === "sm" ? "sm:max-w-sm" : size === "lg" ? "sm:max-w-4xl" : "sm:max-w-lg"
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="type-display text-2xl sm:text-3xl text-ink">
              {title}
            </h2>
            {description ? (
              <p id={`${id}-desc`} className="mt-2 text-sm break-words text-ink-muted">
                {description}
              </p>
            ) : null}
          </div>
          <IconButton label="Close" onClick={onClose} className="-mt-1.5 -mr-2">
            <X className="h-5 w-5" aria-hidden="true" />
          </IconButton>
        </div>
        {children}
      </div>
    </div>
  );
}
