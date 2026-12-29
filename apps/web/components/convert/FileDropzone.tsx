"use client";

import { useState, type DragEvent, type ReactNode } from "react";
import { Upload, X } from "lucide-react";
import { iconButtonClass } from "@/components/ui/Button";
import FormatIcon from "@/components/convert/FormatIcon";
import { ACCEPTED_EXTENSIONS, normalizeExtension } from "@/lib/converters/catalog";
import { formatBytes } from "@/lib/dashboard/stats";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { cn } from "@/lib/utils";

const ACCEPT = ACCEPTED_EXTENSIONS.map((ext) => `.${ext}`).join(",");

export function getExtension(filename: string): string {
  return normalizeExtension(filename.match(/\.([^.]+)$/)?.[1] ?? "");
}

/**
 * The file picker: a label around a real (visually hidden) file input, so
 * click, drop, Tab and Enter all work without any scripting of our own.
 */
export function FilePicker({
  onFileSelect,
  accept = ACCEPT,
  className,
  children,
}: {
  onFileSelect: (file: File) => void;
  accept?: string;
  className?: string;
  children: ReactNode;
}) {
  const [dragging, setDragging] = useState(false);

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) onFileSelect(dropped);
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
        "transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ember",
        className
      )}
    >
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) onFileSelect(picked);
          // Lets the same file be picked again after it's removed.
          e.target.value = "";
        }}
      />
      {children}
    </label>
  );
}

export default function FileDropzone({
  onFileSelect,
  accept,
  title = "Drop a file here",
  formats = "PDF, Word, Excel, PowerPoint, EPUB, HTML, Markdown or text",
}: {
  onFileSelect: (file: File) => void;
  accept?: string;
  title?: string;
  formats?: string;
}) {
  return (
    <FilePicker
      onFileSelect={onFileSelect}
      accept={accept}
      className="group flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-line-strong px-5 py-12 text-center hover:border-ember data-dragging:border-ember data-dragging:bg-ember-soft sm:py-16"
    >
      <span className="text-xl font-semibold text-ink">{title}</span>
      <span className="mt-1.5 max-w-xs text-[15px] text-ink-muted">
        {formats}, up to {MAX_UPLOAD_LABEL}
      </span>
      <span className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-lg bg-ember px-5 font-semibold text-on-ember transition-colors group-hover:bg-ember-deep">
        <Upload className="h-4.5 w-4.5" aria-hidden="true" />
        Choose a file
      </span>
    </FilePicker>
  );
}

/** The chosen file, with a way to clear it. */
export function SelectedFile({
  file,
  problem,
  onRemove,
  disabled,
}: {
  file: File;
  problem?: string | null;
  onRemove: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-4">
      <FormatIcon ext={getExtension(file.name) || "?"} />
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
        disabled={disabled}
        aria-label={`Remove ${file.name}`}
        className={iconButtonClass}
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
