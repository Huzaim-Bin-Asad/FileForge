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
      <div role="tablist" aria-label="Format you have" onKeyDown={onKeyDown} className="flex items-end">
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
              style={{ backgroundColor: folder(ext), zIndex: active ? FORMATS.length + 1 : FORMATS.length - i }}
              className={cn(
                "relative min-w-0 overflow-hidden rounded-t-lg font-semibold whitespace-nowrap text-white ease-out-soft focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white motion-safe:transition-[flex-grow,width,height] motion-safe:duration-300 sm:flex-none sm:rounded-t-xl sm:not-first:-ml-2.5 sm:not-first:pl-2.5",
                active ? "h-13 grow-2 basis-0 sm:h-14 sm:w-34 lg:w-52" : "h-11 grow basis-0 sm:h-12 sm:w-18 sm:hover:h-13 lg:w-22"
              )}
            >
              <span className={cn("type-narrow text-[13px] font-bold tracking-wide uppercase sm:text-sm", active && "sm:hidden")}>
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
          className="rounded-b-xl p-2.5 sm:rounded-tr-xl sm:p-5"
        >
          <div className="grid grid-cols-2 gap-2 sm:gap-3.5 lg:grid-cols-4">
            <h3 className="unveil type-display flex flex-col justify-center px-2 text-[min(7.4vw,2rem)] text-white sm:px-3 sm:text-5xl lg:text-6xl">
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
                    backgroundColor: lighter(from, 11),
                    animationDelay: `${i * 35}ms`,
                  } as CSSProperties
                }
                className="dog-ear wipe row-in group flex min-h-24 flex-col justify-between gap-3 rounded-lg rounded-tr-none p-3 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:min-h-48 sm:p-5"
              >
                <span aria-hidden="true">
                  <FormatTag ext={t.to} className="outline-white/80 group-hover:outline-2 sm:h-8 sm:w-14 sm:text-base" />
                </span>
                <span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="type-display text-[min(5.3vw,1.25rem)] sm:text-3xl">
                      <span className="sr-only">{FORMAT_NAMES[from]} to </span>
                      {FORMAT_NAMES[t.to]}
                    </span>
                    <ArrowUpRight
                      className="hidden h-5 w-5 shrink-0 ease-out-soft motion-safe:transition-transform motion-safe:duration-250 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 sm:block"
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
