import Link from "next/link";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

const link = "font-medium text-ember underline underline-offset-3";

const FAQS: { q: string; a: ReactNode }[] = [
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
    q: "Can it read scanned PDFs?",
    a: "No. A scan is a picture of a page, and FileForge doesn’t do text recognition. If you can select the text in your PDF viewer, it will convert.",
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
    q: `Why is the limit ${MAX_UPLOAD_LABEL}?`,
    a: "It is the largest upload our hosting accepts in one request, with a little room to spare. Splitting a long PDF or removing its images usually gets it under.",
  },
  {
    q: "Can I convert files from my own code?",
    a: (
      <>
        Yes. Create a free account, generate a key and send files to the{" "}
        <Link href="/docs" className={link}>
          API
        </Link>
        .
      </>
    ),
  },
];

/** Native <details>: opens without JavaScript and is found by the browser's in-page search. */
export default function Faq() {
  return (
    <div className="max-w-3xl border-t border-line">
      {FAQS.map((f) => (
        <details key={f.q} className="smooth-details group border-b border-line">
          <summary className="flex min-h-16 list-none items-center justify-between gap-4 py-4 text-lg font-semibold text-ink [&::-webkit-details-marker]:hidden">
            {f.q}
            <Plus
              className="h-5 w-5 shrink-0 text-ink-muted transition-transform duration-250 motion-reduce:transition-none group-open:rotate-45"
              aria-hidden="true"
            />
          </summary>
          <p className="max-w-2xl pb-6 leading-relaxed text-ink-muted">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
