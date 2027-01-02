"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { cn } from "@/lib/utils";

const link = "font-medium text-ember-deep underline underline-offset-3";

/** In the order they come up: can I use it, what will I get, why did it fail, where does my file go. */
const FAQS: { q: string; a: ReactNode }[] = [
  {
    q: "Do I need an account, and does it cost anything?",
    a: "No to both. You can convert without signing up, and there is no paid plan. A free account adds a history of your files and keys for the API.",
  },
  {
    q: "Will the result look exactly like my original?",
    a: (
      <>
        No. FileForge carries over the text and its basic structure, such as headings, lists and
        ruled tables. Images, fonts and page layout don’t come across. Each{" "}
        <Link href="/tools" className={link}>
          conversion page
        </Link>{" "}
        lists what is kept and what isn’t.
      </>
    ),
  },
  {
    q: "Do Excel formulas still work afterwards?",
    a: "No. You get the result each formula had when the file was last saved, not the formula itself. Keep your original spreadsheet if you need to recalculate.",
  },
  {
    q: "Can it read scanned PDFs?",
    a: "No. A scan is a picture of a page, and FileForge doesn’t do text recognition. If you can select the text in your PDF viewer, it will convert.",
  },
  {
    q: "Does it work with languages like Arabic, Chinese or Russian?",
    a: "Between the other formats, yes. The exception is converting to PDF: only Western European letters can be printed there, and anything else comes out as a question mark.",
  },
  {
    q: "Can I use older files, like .doc or .xls?",
    a: "Not directly. Open the file in Word, Excel or PowerPoint, save it as .docx, .xlsx or .pptx, then convert that copy.",
  },
  {
    q: "Why won’t my file convert?",
    a: "Usually because it is password-protected, damaged, or not the type its name says. Remove the password or save a fresh copy, then try again. E-books with DRM can’t be opened at all.",
  },
  {
    q: `Why is the limit ${MAX_UPLOAD_LABEL}?`,
    a: "It is the largest upload our hosting accepts in one request, with a little room to spare. Splitting a long PDF or removing its images usually gets it under.",
  },
  {
    q: "Can I convert several files at once?",
    a: (
      <>
        Pictures, yes: choose up to 60 and they become one PDF. Other files go one at a
        time here. For a batch, send the files one after
        another from your own code with the{" "}
        <Link href="/docs" className={link}>
          API
        </Link>
        .
      </>
    ),
  },
  {
    q: "What happens to my file?",
    a: (
      <>
        Without an account it is converted in memory, sent back to you and not saved. With an
        account, the original and the result are saved to your history until you delete them.{" "}
        <Link href="/file-handling" className={link}>
          Read the details
        </Link>
        .
      </>
    ),
  },
  {
    q: "Is my file shared with anyone?",
    a: "Not with any other conversion service. FileForge converts it on its own server, which is hosted on Vercel. Saved files have no public link and open only with your login or your API key.",
  },
];

/** One answer open at a time: opening a question closes the last one. */
export default function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  const id = useId();
  return (
    <div className="border-t-2 border-ink">
      {FAQS.map((f, i) => {
        const active = open === i;
        return (
          <div key={f.q} className="border-b border-line-strong">
            <h3>
              <button
                type="button"
                id={`${id}-q${i}`}
                aria-expanded={active}
                aria-controls={`${id}-a${i}`}
                onClick={() => setOpen(active ? null : i)}
                className={cn(
                  "group flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left text-base font-semibold transition-colors duration-300 hover:text-ember-deep sm:min-h-18 sm:py-4 sm:text-xl",
                  active ? "text-ember-deep" : "text-ink"
                )}
              >
                {f.q}
                <span
                  className={cn(
                    "grid h-7 w-7 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-full border ease-out-soft motion-safe:transition-[rotate,background-color,border-color,color] motion-safe:duration-400",
                    active
                      ? "rotate-135 border-ember bg-ember text-on-ember"
                      : "border-line-strong text-ink group-hover:border-ember-deep group-hover:text-ember-deep"
                  )}
                >
                  <Plus className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                </span>
              </button>
            </h3>
            {/* Animating the row from 0fr to 1fr reaches the answer's own height in every browser. */}
            <div
              id={`${id}-a${i}`}
              role="region"
              aria-labelledby={`${id}-q${i}`}
              inert={!active}
              className={cn(
                "grid ease-out-soft motion-safe:transition-[grid-template-rows] motion-safe:duration-400",
                active ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
              )}
            >
              <div className="min-h-0 overflow-hidden">
                <p
                  className={cn(
                    "max-w-2xl pb-5 text-[15px] leading-relaxed text-ink-muted sm:pb-7 sm:text-[17px] ease-out-soft motion-safe:transition-[opacity,translate] motion-safe:duration-400",
                    active ? "opacity-100" : "-translate-y-3 opacity-0"
                  )}
                >
                  {f.a}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
