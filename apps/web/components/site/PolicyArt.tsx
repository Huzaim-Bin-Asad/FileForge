import { useId, type ReactNode } from "react";
import { ArrowRight, LockKeyhole, Moon, Sun, Trash2 } from "lucide-react";
import FormatIcon from "@/components/convert/FormatIcon";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { cn } from "@/lib/utils";

/**
 * Drawings for the file handling page and the privacy and cookie policies. All decorative, and only on wide
 * screens, where the space beside the text would otherwise be empty.
 */

/** Top of the privacy policy: a sheet with its details blacked out, locked. */
export function LockedSheet() {
  return (
    <div aria-hidden="true" className="relative mx-auto hidden h-80 w-96 lg:block">
      <span className="absolute top-10 left-2 -rotate-12">
        <FormatIcon ext="pdf" className="drop-in h-52 [animation-delay:150ms]" />
      </span>
      <span className="absolute top-10 right-2 rotate-12">
        <FormatIcon ext="docx" className="drop-in h-52 [animation-delay:220ms]" />
      </span>
      <svg viewBox="0 0 224 296" className="on-paper drop-in absolute top-2 left-20 h-74 w-56 [animation-delay:290ms]">
        <path d="M8 0h164l52 52v236a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8Z" fill="var(--surface-elevated)" />
        <path d="M172 0l52 52h-44a8 8 0 0 1-8-8V0Z" fill="var(--hover)" stroke="var(--line-strong)" />
        {/* Each row is a short label and the blacked-out detail under it. */}
        {[44, 100, 156, 212].map((y, i) => (
          <g key={y}>
            <rect x="28" y={y} width={[52, 40, 64, 46][i]} height="7" rx="2" fill="var(--line-strong)" />
            <rect x="28" y={y + 15} width={[120, 168, 136, 92][i]} height="20" rx="2" fill="var(--ink)" />
          </g>
        ))}
      </svg>
      <span className="pop-in absolute right-10 bottom-0 grid h-24 w-24 place-items-center rounded-full bg-ember text-on-ember ring-8 ring-surface [animation-delay:600ms]">
        <LockKeyhole className="h-11 w-11" strokeWidth={2.25} />
      </span>
    </div>
  );
}

/** Top of the cookie policy. */
export function CookiePlate() {
  return (
    <div aria-hidden="true" className="relative mx-auto hidden h-80 w-96 lg:block">
      <Cookie tone="ember" className="drop-in absolute right-0 bottom-0 h-40 w-40 rotate-45 [animation-delay:150ms]" />
      <Cookie bitten className="drop-in absolute top-0 left-2 h-72 w-72 [animation-delay:260ms]" />
    </div>
  );
}

/** Top of the file handling page: a file going in on one side of the line and out on the other. */
export function FileCrossing() {
  return (
    <div aria-hidden="true" className="relative mx-auto hidden h-80 w-96 lg:block">
      <span className="absolute top-14 left-0 -rotate-6">
        <FormatIcon ext="pdf" className="drop-in h-52 [animation-delay:150ms]" />
      </span>
      <span className="absolute top-14 right-0 rotate-6">
        <FormatIcon ext="docx" className="drop-in h-52 [animation-delay:260ms]" />
      </span>
      <span className="absolute inset-y-0 left-1/2 -ml-0.5 w-1 bg-ember ring-8 ring-surface" />
      <span className="absolute top-[36%] left-1/2 -translate-1/2">
        <span className="pop-in grid h-20 w-20 place-items-center rounded-full bg-ember text-on-ember ring-8 ring-surface [animation-delay:600ms]">
          <ArrowRight className="h-9 w-9" strokeWidth={2.25} />
        </span>
      </span>
    </div>
  );
}

const CHIPS = [
  [34, 30, 6],
  [60, 24, 4],
  [25, 56, 5],
  [50, 50, 7],
  [74, 56, 5],
  [40, 76, 5],
  [63, 77, 6],
] as const;

function Cookie({
  tone = "pale",
  bitten,
  className,
}: {
  tone?: "pale" | "ember";
  bitten?: boolean;
  className?: string;
}) {
  const mask = useId();
  return (
    <svg viewBox="0 0 100 100" className={cn("on-paper", className)}>
      {bitten ? (
        <mask id={mask}>
          <rect width="100" height="100" fill="#fff" />
          <circle cx="82" cy="13" r="13" />
          <circle cx="95" cy="31" r="12" />
          <circle cx="68" cy="3" r="8" />
        </mask>
      ) : null}
      <g mask={bitten ? `url(#${mask})` : undefined}>
        <circle cx="50" cy="50" r="48" fill={tone === "ember" ? "var(--ember)" : "var(--ember-soft)"} />
        {CHIPS.map(([cx, cy, r]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="var(--ink)" />
        ))}
      </g>
      {bitten ? (
        <g fill="var(--ember-soft)">
          <circle cx="82" cy="15" r="2.4" />
          <circle cx="91" cy="23" r="1.6" />
          <circle cx="90" cy="9" r="1.3" />
        </g>
      ) : null}
    </svg>
  );
}

/** Goes inside a PolicyPage section, under its heading. The section needs `relative` and room for it. */
function SectionArt({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="absolute top-24 left-0 hidden h-24 items-center lg:col-start-1! lg:flex">
      {children}
    </div>
  );
}

/** The original leaves nothing behind; only the result goes home with you. */
export function NothingKept() {
  return (
    <SectionArt>
      <svg viewBox="0 0 40 50" className="h-20 text-line-strong">
        <path
          d="M4 1h23l12 12v32a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4Z"
          fill="none"
          stroke="currentColor"
          strokeDasharray="3 3"
        />
      </svg>
      <svg viewBox="0 0 12 8" className="mx-4 h-4 w-6 text-ink-muted">
        <path d="M0 4h10M7 1l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      <FormatIcon ext="docx" className="h-20 rotate-6" />
    </SectionArt>
  );
}

export function KeptSheets() {
  return (
    <SectionArt>
      <FormatIcon ext="pdf" className="ml-2 h-20 -rotate-12" />
      <FormatIcon ext="xlsx" className="relative z-1 -ml-5 h-22" />
      <FormatIcon ext="epub" className="-ml-5 h-20 rotate-12" />
    </SectionArt>
  );
}

export function BinnedSheet() {
  return (
    <SectionArt>
      <FormatIcon ext="pptx" className="ml-2 h-20 -rotate-6" />
      <span className="relative mt-10 -ml-5 grid h-11 w-11 place-items-center rounded-full bg-ember text-on-ember ring-4 ring-surface">
        <Trash2 className="h-5 w-5" />
      </span>
    </SectionArt>
  );
}

/** A sheet measured against the upload limit. */
export function SizeLimit() {
  return (
    <SectionArt>
      <FormatIcon ext="txt" className="h-22" />
      <span className="ml-3 h-22 w-3 border-y-2 border-r-2 border-ink" />
      <span className="type-display ml-3 text-3xl text-ink">{MAX_UPLOAD_LABEL}</span>
    </SectionArt>
  );
}

/** One for each cookie in the list beside it. */
export function FourCookies() {
  return (
    <SectionArt>
      {[0, 1, 2, 3].map((i) => (
        <Cookie
          key={i}
          tone="ember"
          className={cn("h-16 w-16 rounded-full ring-4 ring-surface", i > 0 && "-ml-4", ["", "rotate-45", "rotate-90", "-rotate-45"][i])}
        />
      ))}
    </SectionArt>
  );
}

/** A browser window, half in each theme. */
export function ThemeWindow() {
  return (
    <SectionArt>
      <span className="grid h-24 w-40 grid-cols-2 overflow-hidden rounded-xl border border-line-strong">
        <span className="on-paper grid place-items-center bg-surface-elevated">
          <Sun className="h-7 w-7" />
        </span>
        <span className="on-ink grid place-items-center">
          <Moon className="h-7 w-7" />
        </span>
      </span>
    </SectionArt>
  );
}
