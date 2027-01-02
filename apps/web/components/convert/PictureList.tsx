"use client";

import { useCallback, useRef, useState, type DragEvent } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, X } from "lucide-react";
import { FilePicker } from "@/components/convert/FileDropzone";
import { MAX_PICTURES } from "@/components/convert/pictures";
import Button from "@/components/ui/Button";
import type { Picture } from "@/lib/preview/store";
import { cn } from "@/lib/utils";

function Thumbnail({ picture }: { picture: Picture }) {
  const show = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return;
      const url = URL.createObjectURL(new Blob([picture.bytes], { type: picture.mime }));
      img.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [picture]
  );
  // eslint-disable-next-line @next/next/no-img-element -- it only exists in this browser
  return <img ref={show} alt="" width={picture.width} height={picture.height} draggable={false} className="h-full w-full object-contain" />;
}

/** The chosen pictures in page order, to rearrange before they become a PDF. */
export default function PictureList({
  pictures,
  reading,
  problem,
  onChange,
  onAdd,
}: {
  pictures: Picture[];
  reading: boolean;
  problem?: string | null;
  /** An empty list starts over. */
  onChange: (pictures: Picture[]) => void;
  onAdd: (files: File[]) => void;
}) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const count = pictures.length;

  function move(id: string, to: number) {
    const picture = pictures.find((p) => p.id === id);
    if (!picture || pictures[to]?.id === id) return;
    onChange(pictures.filter((p) => p.id !== id).toSpliced(to, 0, picture));
    setSaid(`${picture.name} is now page ${to + 1} of ${count}.`);
  }
  function remove(at: number) {
    setSaid(`${pictures[at]!.name} removed.`);
    onChange(pictures.toSpliced(at, 1));
    // The button that had focus is gone.
    window.setTimeout(() => list.current?.focus());
  }

  const button = "grid h-9 min-w-0 flex-1 place-items-center text-ink-muted hover:bg-hover hover:text-ink focus-visible:-outline-offset-2 disabled:opacity-35";
  const holdsFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  return (
    <div
      onDragOver={(e) => holdsFiles(e) && e.preventDefault()}
      onDrop={(e) => {
        // The button below takes its own. Anywhere else, the browser would leave this page to show the file.
        if (!holdsFiles(e) || e.defaultPrevented) return;
        e.preventDefault();
        if (!reading) onAdd([...e.dataTransfer.files]);
      }}
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="font-semibold text-ink">{count === 1 ? "1 picture" : `${count} pictures, one to a page`}</p>
        <button type="button" disabled={reading} onClick={() => onChange([])} className="min-h-8 text-sm text-ink-muted underline underline-offset-3 hover:text-ink disabled:opacity-50">
          Start over
        </button>
      </div>
      <ol ref={list} tabIndex={-1} aria-label="Pictures in page order" className="grid max-h-96 grid-cols-2 gap-2 overflow-y-auto p-0.5 outline-none sm:grid-cols-3">
        {pictures.map((picture, i) => (
          <li
            key={picture.id}
            draggable={!reading && count > 1}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", picture.name);
              setDragged(picture.id);
            }}
            onDragEnd={() => setDragged(null)}
            onDragOver={(e) => dragged && e.preventDefault()}
            onDrop={(e) => {
              if (!dragged) return;
              e.preventDefault();
              move(dragged, i);
              setDragged(null);
            }}
            className={cn("min-w-0 overflow-hidden rounded-lg border border-line-strong bg-surface-elevated", count > 1 && "cursor-grab", dragged === picture.id && "opacity-40")}
          >
            <div className="relative h-28 bg-surface p-1.5">
              <Thumbnail picture={picture} />
              <span className="absolute top-1.5 left-1.5 grid h-6 min-w-6 place-items-center rounded-md bg-ink px-1.5 text-xs font-semibold text-surface-elevated tabular-nums">
                <span className="sr-only">Page </span>
                {i + 1}
              </span>
            </div>
            <p className="truncate px-2 pt-1.5 text-sm text-ink" title={picture.name}>
              {picture.name}
            </p>
            <div className="flex">
              <button type="button" disabled={reading || i === 0} aria-label={`Move ${picture.name} earlier`} title="Move earlier" onClick={() => move(picture.id, i - 1)} className={button}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" disabled={reading || i === count - 1} aria-label={`Move ${picture.name} later`} title="Move later" onClick={() => move(picture.id, i + 1)} className={button}>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" disabled={reading} aria-label={`Remove ${picture.name}`} title="Remove" onClick={() => remove(i)} className={button}>
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {said}
      </p>
      {problem ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {problem}
        </p>
      ) : null}
      {count >= MAX_PICTURES ? (
        <p className="mt-3 text-sm text-ink-muted">That’s the most one PDF can take.</p>
      ) : reading ? (
        <Button variant="secondary" loading className="mt-3 w-full">
          Opening your pictures…
        </Button>
      ) : (
        <FilePicker
          multiple
          accept="image/*"
          onFilesSelect={onAdd}
          className="mt-3 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line-strong px-4 text-[15px] font-semibold text-ink hover:border-ink data-dragging:border-solid data-dragging:border-ember-deep data-dragging:bg-ember-soft"
        >
          <ImagePlus className="h-4.5 w-4.5" aria-hidden="true" />
          Add more pictures
        </FilePicker>
      )}
    </div>
  );
}
