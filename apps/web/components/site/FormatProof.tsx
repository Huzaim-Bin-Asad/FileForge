"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, ArrowRight, ChevronsLeftRight } from "lucide-react";
import Button from "@/components/ui/Button";
import { FormatTag } from "@/components/convert/FormatIcon";
import { SOURCES, resultFor } from "@/components/site/proofViews";
import { FORMAT_NAMES, TOOLS, toolName, type Tool } from "@/lib/tools";
import { cn } from "@/lib/utils";

/** Those with a sample to show, which pictures don't have. */
const FORMATS = Object.keys(FORMAT_NAMES).filter((ext) => ext in SOURCES);
const find = (from: string, to: string) => TOOLS.find((t) => t.from === from && t.to === to);

/** Where the line stops: far enough right that the whole result can be read. */
const RESTING = 95;
/** Just outside the left edge, where only the original shows. */
const OUTSIDE = -20;
/** The line's way back (0.5s in globals.css) and a beat on the original. */
const BACK_MS = 750;
const FIRST_LOOK_MS = 600;

/** A sample file and its conversion, with a line you can drag between the two. */
export default function FormatProof() {
  const [tool, setTool] = useState(() => find("pdf", "docx")!);
  // The pair whose result is on the sheet. It trails `tool` while the line slides
  // back, so a result is only ever swapped while it is out of sight.
  const [shown, setShown] = useState(tool);
  // The original being replaced, kept underneath while the new one fades in.
  const [previous, setPrevious] = useState(tool.from);
  const [split, setSplit] = useState(OUTSIDE);
  const [line, setLine] = useState<"back" | "across" | undefined>();
  const frame = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const { from, to } = tool;

  function across(next: Tool, delay: number) {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setShown(next);
      setLine("across");
      setSplit(RESTING);
    }, delay);
  }

  /** Picking the format that is already on the other side trades the two places. */
  function show(nextFrom: string, nextTo: string) {
    const next = find(nextFrom, nextTo) ?? find(to, from)!;
    if (next.from !== from) setPrevious(from);
    setTool(next);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      across(next, 0);
      return;
    }
    setLine("back");
    setSplit(OUTSIDE);
    across(next, BACK_MS);
  }

  /** Taking hold of the line ends the animation. */
  function drag(value: number) {
    window.clearTimeout(timer.current);
    setShown(tool);
    setLine(undefined);
    setSplit(value);
  }

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        // Picking a format before this fires has already started the line.
        if (!timer.current) across(tool, FIRST_LOOK_MS);
        observer.disconnect();
      },
      { threshold: 0.4 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer.current);
      timer.current = 0;
    };
    // Only the first pair is started by scrolling to it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="grid gap-4 sm:gap-6 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-x-10">
      <div className="min-w-0">
        <div className="grid gap-2.5 sm:gap-4 lg:grid-cols-2 lg:gap-3">
          <FormatList title="From" value={from} selected="border-ink bg-ink text-surface-elevated" onPick={(ext) => show(ext, to)} />
          <FormatList
            title="To"
            value={to}
            selected="border-ember bg-ember text-on-ember"
            onPick={(ext) => show(from, ext)}
          />
        </div>
        <Button variant="secondary" onClick={() => show(to, from)} className="mt-2.5 w-full sm:mt-4">
          <ArrowLeftRight className="h-4.5 w-4.5" aria-hidden="true" />
          Swap direction
        </Button>
      </div>

      <div className="relative p-3 sm:p-5">
        <CropMarks />
        <div
          ref={frame}
          className="@container relative h-[19rem] overflow-hidden border border-line-strong select-none has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ember-deep sm:h-[34rem]"
        >
          <div
            className="proof absolute inset-0"
            data-line={line}
            style={{ "--p": split / 100 } as React.CSSProperties}
            aria-hidden="true"
          >
            <div className="absolute inset-0">
              {previous !== from ? <div className="absolute inset-0">{SOURCES[previous]}</div> : null}
              <div key={from} className="proof-source absolute inset-0">
                {SOURCES[from]}
              </div>
              <SideLabel side="From" ext={from} className="bg-ink text-surface-elevated" />
            </div>
            {/* The label sits in the same place on both layers, so it changes as the line passes. */}
            <div className="proof-to absolute inset-0">
              {resultFor(shown.from, shown.to).view}
              <SideLabel side="To" ext={shown.to} className="bg-ember text-on-ember" />
            </div>
            <span className="proof-line">
              <span className="absolute top-1/2 left-1/2 grid h-11 w-11 -translate-1/2 place-items-center rounded-full bg-ember text-on-ember">
                <ChevronsLeftRight className="h-5 w-5" />
              </span>
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.max(split, 0)}
            onChange={(e) => drag(Number(e.target.value))}
            aria-label={`Compare the ${FORMAT_NAMES[from]} file with its ${FORMAT_NAMES[to]} version`}
            aria-valuetext={`${Math.max(split, 0)}% ${FORMAT_NAMES[to]}`}
            className="proof-range"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-3 lg:col-start-2 lg:px-5">
        <p aria-live="polite" className="max-w-2xl sm:text-lg text-ink">
          <span className="font-semibold">{toolName(tool)}.</span> {resultFor(from, to).note}
        </p>
        <Link
          href={`/tools/${tool.slug}`}
          prefetch={false}
          className="group inline-flex min-h-11 items-center gap-2 font-semibold text-ember-deep underline underline-offset-4 hover:text-ink"
        >
          Convert {toolName(tool)}
          <ArrowRight className="h-4 w-4 motion-safe:transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

/** One side of the pair: a column on wide screens, a row that scrolls sideways on phones. */
function FormatList({
  title,
  value,
  selected,
  onPick,
}: {
  title: string;
  value: string;
  /** Classes for the chosen format. */
  selected: string;
  onPick: (ext: string) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 font-semibold sm:mb-2 sm:text-lg text-ink">{title}</legend>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 scrollbar-none sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-col lg:gap-0 lg:overflow-visible lg:border-t-2 lg:border-ink lg:p-0">
        {FORMATS.map((ext) => (
          <label
            key={ext}
            className={cn(
              "relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-2 text-sm sm:gap-2.5 sm:px-2.5 sm:text-[15px] font-medium transition-colors duration-200 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ember-deep lg:min-h-14 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:has-focus-visible:z-1",
              ext === value ? selected : "border-line-strong text-ink hover:bg-hover"
            )}
          >
            <input
              type="radio"
              name={`proof-${title}`}
              checked={ext === value}
              onChange={() => onPick(ext)}
              className="sr-only"
            />
            <FormatTag ext={ext} />
            {FORMAT_NAMES[ext]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Which side of the conversion you're looking at, in the colors of the lists that pick it. */
function SideLabel({ side, ext, className }: { side: string; ext: string; className: string }) {
  return (
    <span
      className={cn(
        "absolute bottom-2.5 left-2.5 inline-flex items-center gap-2 rounded-md py-1 pr-1 pl-2.5 text-sm font-semibold sm:bottom-3 sm:left-3 sm:py-1.5 sm:pr-1.5 sm:pl-3 sm:text-base",
        className
      )}
    >
      {side}
      <FormatTag ext={ext} className="sm:h-7 sm:w-13 sm:text-sm" />
    </span>
  );
}

/** Printer's trim marks at the four corners. */
function CropMarks() {
  return (
    <span aria-hidden="true">
      {["top-0 left-0 border-t border-l", "top-0 right-0 border-t border-r", "bottom-0 left-0 border-b border-l", "right-0 bottom-0 border-r border-b"].map(
        (corner) => (
          <span key={corner} className={cn("absolute h-6 w-6 border-ink", corner)} />
        )
      )}
    </span>
  );
}
