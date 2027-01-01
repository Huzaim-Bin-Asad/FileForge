import type { ReactNode } from "react";
import { Download } from "lucide-react";
import FormatIcon from "@/components/convert/FormatIcon";
import { cn } from "@/lib/utils";

/** Left to right in the folder: how each sheet leans and how far down it is tucked. */
const SHEETS = [
  ["pdf", "-rotate-4 translate-y-[14%]"],
  ["docx", "rotate-3 translate-y-[9%]"],
  ["xlsx", "-rotate-2 translate-y-[16%]"],
  ["pptx", "rotate-4 translate-y-[11%]"],
  ["epub", "-rotate-3 translate-y-[15%]"],
  ["html", "rotate-2 translate-y-[9%]"],
] as const;

const INSIDE = [
  ["History", "Every result, ready to download again."],
  ["Collections", "Files grouped your way."],
  ["API keys", "For converting from your own code."],
] as const;

/** Beside the log-in form: a folder of sheets, with what is in the account written on the front. */
export function AccountFolder() {
  return (
    <div>
      <div aria-hidden="true" className="relative flex h-20 pr-24 pl-3 xl:h-28 xl:pr-32 xl:pl-4">
        <span className="absolute inset-x-0 top-9 -bottom-3 rounded-tl-xl border border-line-strong bg-hover" />
        <span className="absolute top-4 right-0 h-5.25 w-20 rounded-t-xl border border-b-0 border-line-strong bg-hover xl:w-28" />
        {SHEETS.map(([ext, pose], i) => (
          // The slot holds still, so a lifted sheet doesn't slip out from under the pointer.
          <span key={ext} className="group/sheet relative flex min-w-0 flex-1 justify-center">
            <span className={cn("shrink-0", pose)}>
              <span className="drop-in block" style={{ animationDelay: `${150 + i * 50}ms` }}>
                <FormatIcon
                  ext={ext}
                  className="h-20 motion-safe:transition-[translate] motion-safe:duration-300 motion-safe:ease-spring group-hover/sheet:-translate-y-[7%] xl:h-28"
                />
              </span>
            </span>
          </span>
        ))}
      </div>
      <ul className="relative grid grid-cols-3 divide-x divide-line-strong rounded-xl border border-line-strong bg-surface-elevated py-5">
        {INSIDE.map(([name, text]) => (
          <li key={name} className="px-4 xl:px-6">
            <p className="type-display text-2xl text-ink xl:text-3xl">{name}</p>
            <p className="mt-1.5 text-sm text-ink-muted xl:text-[15px]">{text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Beside the sign-up form: what an account adds to converting without one. Keep in step with file-handling/page.tsx. */
export function AccountPerks() {
  return (
    <ul className="border-t-2 border-ink">
      <Perk title="Files don’t expire" text="Originals and results stay until you delete them.">
        <FormatIcon ext="pdf" className="h-13 -rotate-6" />
        <span className="absolute right-4 bottom-0 grid h-7 w-7 place-items-center rounded-full bg-ember text-on-ember">
          <Download className="h-4 w-4" />
        </span>
      </Perk>
      <Perk title="Collections" text="Keep the files for one project together.">
        <FormatIcon ext="docx" className="h-12 translate-x-4 -rotate-12" />
        <FormatIcon ext="xlsx" className="relative z-1 h-13" />
        <FormatIcon ext="epub" className="h-12 -translate-x-4 rotate-12" />
      </Perk>
      <Perk title="Your own API key" text="Convert files from your own code, also free.">
        <span className="rounded-lg border border-line-strong bg-code px-2.5 py-2 font-mono text-xs text-code-ink">
          <span className="text-code-command">curl</span> <span className="text-code-flag">-F</span> file
        </span>
      </Perk>
    </ul>
  );
}

function Perk({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-5 border-b border-line-strong py-3.5">
      <span aria-hidden="true" className="relative flex h-14 w-28 shrink-0 items-center justify-center">
        {children}
      </span>
      <div className="min-w-0">
        <p className="text-lg font-semibold text-ink">{title}</p>
        <p className="text-ink-muted">{text}</p>
      </div>
    </li>
  );
}
