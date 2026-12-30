import type { Metadata } from "next";
import Link from "next/link";
import { PageBand, container } from "@/components/site/Section";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "What happens to your files | FileForge",
  description:
    "How FileForge handles the documents you convert, with and without an account, and how to delete them.",
  alternates: { canonical: "/file-handling" },
};

const link = "font-medium text-ember-deep underline underline-offset-3";

/** Every statement here describes current code. Keep it in step with lib/conversions.ts and lib/conversionStorage.ts. */
export default function FileHandlingPage() {
  return (
    <article>
      <PageBand
        title="What happens to your files"
        intro="It depends on whether you are logged in when you convert."
      />

      <div
        className={cn(
          container,
          "py-2 leading-relaxed text-ink-muted sm:py-10 sm:text-lg [&_h2]:mb-2.5 sm:[&_h2]:mb-4 [&_h2]:type-display [&_h2]:text-2xl sm:[&_h2]:text-3xl [&_h2]:text-ink [&>section]:border-b [&>section]:border-line-strong [&>section]:py-6 sm:[&>section]:py-10 [&>section:last-child]:border-0 lg:[&>section]:grid lg:[&>section]:grid-cols-[1fr_2fr] lg:[&>section]:gap-x-16 lg:[&>section>:not(h2)]:col-start-2 [&_li+li]:mt-2 [&_p]:max-w-2xl [&_ul]:max-w-2xl [&_ul]:list-disc [&_ul]:pl-5"
        )}
      >
        <section>
          <h2>Without an account</h2>
          <p>
            Your file is uploaded to our server, converted in memory and sent straight back. Neither
            the original nor the result is saved. Once you leave the page, the only copy of the
            result is the one you downloaded.
          </p>
        </section>

        <section>
          <h2>With an account</h2>
          <p>
            We save the original, the result and the details of the conversion: filename, formats,
            size and time. That is what lets you download a result again. Files sent through the API
            are saved the same way.
          </p>
          <p className="mt-3">
            Files sit in private storage with no public link. They can only be fetched by your
            logged-in account or with one of your API keys.
          </p>
        </section>

        <section>
          <h2>Who does the converting</h2>
          <p>
            FileForge does, on its own server. Your file isn’t passed to another conversion service.
            The site and its file storage are hosted on Vercel.
          </p>
        </section>

        <section>
          <h2>Deleting things</h2>
          <ul>
            <li>
              Delete a conversion from your{" "}
              <Link href="/history" prefetch={false} className={link}>
                history
              </Link>{" "}
              and both of its files are removed. The filename stays listed in the session where you
              converted it, and your usage totals don’t change.
            </li>
            <li>
              Delete your account in{" "}
              <Link href="/profile?tab=danger" prefetch={false} className={link}>
                settings
              </Link>{" "}
              and everything goes: files, history, sessions and API keys.
            </li>
            <li>Files aren’t deleted on a timer. They stay until you do one of the above.</li>
          </ul>
        </section>

        <section>
          <h2>Limits</h2>
          <p>
            Files can be up to {MAX_UPLOAD_LABEL}. To keep the converter available to everyone, we
            limit how many requests one IP address can make per minute.
          </p>
        </section>
      </div>
    </article>
  );
}
