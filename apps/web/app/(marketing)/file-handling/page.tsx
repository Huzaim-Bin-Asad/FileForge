import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/site/Section";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

export const metadata: Metadata = {
  title: "What happens to your files | FileForge",
  description:
    "How FileForge handles the documents you convert, with and without an account, and how to delete them.",
  alternates: { canonical: "/file-handling" },
};

const link = "font-medium text-ember underline underline-offset-3";

/** Every statement here describes current code. Keep it in step with lib/conversions.ts and lib/conversionStorage.ts. */
export default function FileHandlingPage() {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <PageHeading title="What happens to your files">
        It depends on whether you are logged in when you convert.
      </PageHeading>

      <div className="mt-12 space-y-10 leading-relaxed text-ink-muted [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-ink [&_li]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">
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
