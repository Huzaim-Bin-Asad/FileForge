"use client";

import Link from "next/link";
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import { FormatTag } from "@/components/convert/FormatIcon";
import { FORMAT_NAMES, TOOLS } from "@/lib/tools";
import { cn } from "@/lib/utils";

const FORMATS = Object.keys(FORMAT_NAMES);
const color = (ext: string) => `var(--fmt-${ext})`;
/** The format's color, settled down with ink: these are large areas. */
const folder = (ext: string) => `color-mix(in oklab, var(--fmt-${ext}) 80%, #10272a)`;
const lighter = (ext: string, by: number) => `color-mix(in oklab, ${folder(ext)}, #fff ${by}%)`;

/** A folder per format. Its tab says what you have; the sheets inside are what it can become. */
export default function ToolFolders() {
  const [open, setOpen] = useState("pdf");
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});

  function onKeyDown(e: KeyboardEvent) {
    const at = FORMATS.indexOf(open);
    const next = {
      ArrowRight: (at + 1) % FORMATS.length,
      ArrowLeft: (at + FORMATS.length - 1) % FORMATS.length,
      Home: 0,
      End: FORMATS.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setOpen(FORMATS[next]!);
    tabs.current[FORMATS[next]!]?.focus();
  }

  return (
    <div>
      <div role="tablist" aria-label="Format you have" onKeyDown={onKeyDown} className="grid grid-cols-4 gap-2 sm:flex sm:items-end sm:gap-0">
        {FORMATS.map((ext, i) => {
          const active = ext === open;
          return (
            <button
              key={ext}
              ref={(el) => {
                tabs.current[ext] = el;
              }}
              type="button"
              role="tab"
              id={`folder-tab-${ext}`}
              aria-label={`From ${FORMAT_NAMES[ext]}`}
              aria-selected={active}
              aria-controls={`folder-${ext}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setOpen(ext)}
              // Each tab tucks under the one before it, and the open one lies on top.
              style={{ "--tab": folder(ext), zIndex: active ? FORMATS.length + 1 : FORMATS.length - i } as CSSProperties}
              className={cn(
                "relative grid h-12 min-w-0 place-items-center overflow-hidden rounded-lg border font-semibold whitespace-nowrap ease-out-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-deep motion-safe:transition-[width,height] motion-safe:duration-300 sm:block sm:flex-none sm:rounded-t-xl sm:rounded-b-none sm:border-0 sm:bg-(--tab) sm:text-white sm:focus-visible:-outline-offset-4 sm:focus-visible:outline-white sm:not-first:-ml-2.5 sm:not-first:pl-2.5",
                active
                  ? "border-transparent bg-(--tab) text-white sm:h-14 sm:w-34 lg:w-52"
                  : "border-line-strong bg-surface-elevated sm:h-12 sm:w-18 sm:hover:h-13 lg:w-22"
              )}
            >
              {active ? null : <FormatTag ext={ext} className="h-7 w-13 text-sm sm:hidden" />}
              <span
                className={cn(
                  "type-narrow text-base font-bold tracking-wide uppercase sm:text-sm",
                  active ? "sm:hidden" : "hidden sm:inline"
                )}
              >
                {ext}
              </span>
              {active ? <span className="fade-in hidden sm:inline lg:text-lg">{FORMAT_NAMES[ext]}</span> : null}
            </button>
          );
        })}
      </div>

      {FORMATS.map((from) => (
        <div
          key={from}
          role="tabpanel"
          id={`folder-${from}`}
          aria-labelledby={`folder-tab-${from}`}
          hidden={from !== open}
          style={{ backgroundColor: folder(from) }}
          className="mt-3 rounded-xl p-3 sm:mt-0 sm:rounded-tl-none sm:p-5"
        >
          <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-4">
            <h3 className="unveil type-display flex gap-x-[0.25em] px-1 pt-1 pb-2 text-3xl text-white sm:flex-col sm:justify-center sm:px-3 sm:py-0 sm:text-5xl lg:text-6xl">
              <span>From</span>
              <span>{FORMAT_NAMES[from]}</span>
            </h3>
            {TOOLS.filter((t) => t.from === from).map((t, i) => (
              <Link
                key={t.slug}
                href={`/tools/${t.slug}`}
                prefetch={false}
                style={
                  {
                    // The folded corner: the folder behind it, and the back of the sheet.
                    "--cut": folder(from),
                    "--hover": lighter(from, 38),
                    "--line-strong": lighter(from, 38),
                    "--wipe": color(t.to),
                    "--wipe-ink": "#fff",
                    "--sheet": lighter(from, 11),
                    animationDelay: `${i * 35}ms`,
                  } as CSSProperties
                }
                className="sm:dog-ear wipe row-in group flex min-h-13 items-center gap-3 rounded-lg bg-white px-3 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:min-h-48 sm:flex-col sm:items-stretch sm:justify-between sm:rounded-tr-none sm:bg-(--sheet) sm:p-5 sm:text-white"
              >
                <span aria-hidden="true">
                  <FormatTag ext={t.to} className="h-7 w-13 text-sm outline-white/80 group-hover:outline-2 sm:h-8 sm:w-14 sm:text-base" />
                </span>
                <span className="grow sm:grow-0">
                  <span className="flex items-center justify-between gap-2">
                    <span className="type-display text-xl sm:text-3xl">
                      <span className="sr-only">{FORMAT_NAMES[from]} to </span>
                      {FORMAT_NAMES[t.to]}
                    </span>
                    <ArrowUpRight
                      className="h-5 w-5 shrink-0 ease-out-soft motion-safe:transition-transform motion-safe:duration-250 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-1.5 hidden text-sm leading-snug sm:block">
                    {t.summary}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
