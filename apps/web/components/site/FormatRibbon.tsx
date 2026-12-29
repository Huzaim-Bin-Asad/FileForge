"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";
import FormatIcon from "@/components/convert/FormatIcon";
import { IconButton } from "@/components/ui/Button";

/** Real conversions only, ordered so neighbors differ in color. --sheets in globals.css is this length. */
const SHEETS: [from: string, to: string][] = [
  ["pdf", "docx"],
  ["xlsx", "pdf"],
  ["md", "docx"],
  ["pdf", "epub"],
  ["pptx", "pdf"],
  ["pdf", "xlsx"],
  ["docx", "md"],
  ["epub", "pdf"],
  ["pdf", "html"],
  ["txt", "pdf"],
];

// Three copies: one passing the line and one either side, so no edge ever shows.
const TRACK = [...SHEETS, ...SHEETS, ...SHEETS];

/** Sheets sliding past a hot line and coming out as another format. Decorative: hidden from screen readers. */
export default function FormatRibbon() {
  const [paused, setPaused] = useState(false);
  return (
    <div data-paused={paused || undefined} className="ribbon relative h-36 overflow-hidden border-t border-line sm:h-44">
      <div aria-hidden="true">
        <div className="absolute inset-0">
          {[0, 1].map((side) => (
            <div key={side} className="ribbon-half">
              <div className="ribbon-track">
                {TRACK.map((pair, i) => (
                  <span key={i}>
                    <FormatIcon ext={pair[side]!} className="h-18 sm:h-22" />
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <span className="absolute inset-y-0 left-1/2 -ml-px w-0.5 bg-ember ring-2 ring-surface" />
        <span className="ribbon-flare absolute inset-y-0 left-1/2 -ml-10 w-20 bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--ember)_55%,transparent),transparent)]" />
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
