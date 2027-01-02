"use client";

import { useState, type DragEvent, type ReactNode } from "react";
import { Loader2, Upload, X } from "lucide-react";
import { iconButtonClass } from "@/components/ui/Button";
import FormatIcon from "@/components/convert/FormatIcon";
import { ACCEPTED_EXTENSIONS, normalizeExtension } from "@/lib/converters/catalog";
import { formatBytes } from "@/lib/dashboard/stats";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { cn } from "@/lib/utils";

const ACCEPT = [...ACCEPTED_EXTENSIONS.map((ext) => `.${ext}`), "image/*"].join(",");

export function getExtension(filename: string): string {
  return normalizeExtension(filename.match(/\.([^.]+)$/)?.[1] ?? "");
}

/**
 * The file picker: a label around a real (visually hidden) file input, so
 * click, drop, Tab and Enter all work without any scripting of our own.
 */
export function FilePicker({
  onFilesSelect,
  accept = ACCEPT,
  multiple = false,
  className,
  children,
}: {
  /** Never empty. Dropping can give several even without `multiple`. */
  onFilesSelect: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [dragging, setDragging] = useState(false);

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const dropped = [...e.dataTransfer.files];
    if (dropped.length) onFilesSelect(dropped);
  }

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        // Moving over a child also fires dragleave; only react to really leaving.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={handleDrop}
      data-dragging={dragging || undefined}
      className={cn(
        "transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ember-deep",
        className
      )}
    >
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        onChange={(e) => {
          const picked = [...(e.target.files ?? [])];
          if (picked.length) onFilesSelect(picked);
          // Lets the same file be picked again after it's removed.
          e.target.value = "";
        }}
      />
      {children}
    </label>
  );
}

export default function FileDropzone({
  onFilesSelect,
  title = "Drop a file here",
  hint = `PDF, Word, Excel, PowerPoint, EPUB, HTML, Markdown or text, up to ${MAX_UPLOAD_LABEL}, or pictures to put in a PDF`,
  action = "Choose a file",
  sheets = ["docx", "xlsx", "pdf"],
  reading = false,
  refused,
}: {
  /** Extensions of the three sheets shown: left, right, front. */
  sheets?: [string, string, string];
  /** One document, or several pictures. */
  onFilesSelect: (files: File[]) => void;
  title?: string;
  hint?: string;
  action?: string;
  /** Pictures are being opened. */
  reading?: boolean;
  /** Why the last files weren't taken. */
  refused?: string | null;
}) {
  return (
    <FilePicker
      multiple
      onFilesSelect={onFilesSelect}
      className="group flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-line-strong px-4 py-6 text-center hover:border-ink data-dragging:border-ember-deep data-dragging:border-solid data-dragging:bg-ember-soft sm:py-12"
    >
      <span className="sheet-fan mb-3 sm:mb-5" aria-hidden="true">
        {sheets.map((ext, i) => (
          <FormatIcon key={i} ext={ext} className="h-12 sm:h-16" />
        ))}
      </span>
      <span className="type-display text-2xl sm:text-3xl text-ink">{title}</span>
      <span className="mt-1 max-w-xs text-sm sm:mt-1.5 sm:text-[15px] text-ink-muted">
        {hint}
      </span>
      {refused ? (
        <span role="alert" className="mt-3 max-w-sm text-sm text-danger">
          {refused}
        </span>
      ) : null}
      <span className="mt-4 wipe wipe-with inline-flex min-h-12 sm:mt-6 sm:min-h-13 items-center gap-2 rounded-lg bg-ember px-6 font-semibold text-on-ember">
        {reading ? <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" /> : <Upload className="h-4.5 w-4.5" aria-hidden="true" />}
        <span role="status">{reading ? "Opening your pictures…" : action}</span>
      </span>
    </FilePicker>
  );
}

/** The chosen file, with a way to clear it. */
export function SelectedFile({
  file,
  problem,
  onRemove,
}: {
  file: File;
  problem?: string | null;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center gap-4">
      <span className="drop-in relative shrink-0">
        <FormatIcon ext={getExtension(file.name) || "?"} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-ink" title={file.name}>
          {file.name}
        </p>
        <p className="text-sm text-ink-muted">{formatBytes(file.size)}</p>
        {problem ? (
          <p role="alert" className="mt-1 text-sm text-danger">
            {problem}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${file.name}`}
        className={iconButtonClass}
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
