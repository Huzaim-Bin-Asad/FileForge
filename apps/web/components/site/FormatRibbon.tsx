"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";
import FormatIcon from "@/components/convert/FormatIcon";
import { IconButton } from "@/components/ui/Button";

/** Every format once, ordered so neighbors differ in color. --sheets in globals.css is this length. */
const ORDER = ["pdf", "docx", "xlsx", "md", "pptx", "html", "epub", "txt"];

/**
 * Each sheet becomes the next format in the order, so a format comes round again
 * only seven sheets later. The sheet width in globals.css keeps that off screen.
 */
const SHEETS = ORDER.map((from, i) => [from, ORDER[(i + 1) % ORDER.length]!] as const);

// Three copies: one passing the line and one either side, so no edge ever shows.
const TRACK = [...SHEETS, ...SHEETS, ...SHEETS];

/** Sheets sliding past a hot line and coming out as another format. Decorative: hidden from screen readers. */
export default function FormatRibbon() {
  const [paused, setPaused] = useState(false);
  return (
    <div data-paused={paused || undefined} className="ribbon relative h-28 overflow-hidden border-y border-line sm:h-52">
      <div aria-hidden="true">
        <div className="absolute inset-0">
          {[0, 1].map((side) => (
            <div key={side} className="ribbon-half">
              <div className="ribbon-track">
                {TRACK.map((pair, i) => (
                  <span key={i}>
                    <FormatIcon ext={pair[side]!} className="h-14 sm:h-28 lg:h-36" />
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <span className="absolute inset-y-0 left-1/2 -ml-px w-[3px] bg-ember ring-2 ring-surface" />
      </div>
      <IconButton
        label={paused ? "Play animation" : "Pause animation"}
        onClick={() => setPaused((v) => !v)}
        className="absolute right-2 bottom-2 border border-line-strong bg-surface-elevated motion-reduce:hidden"
      >
        {paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
      </IconButton>
    </div>
  );
}
