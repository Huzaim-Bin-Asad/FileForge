import type { Metadata } from "next";
import Link from "next/link";
import { BinnedSheet, FileCrossing, KeptSheets, NothingKept, SizeLimit } from "@/components/site/PolicyArt";
import PolicyPage, { policyLink as link } from "@/components/site/PolicyPage";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

export const metadata: Metadata = {
  title: "What happens to your files | FileForge",
  description:
    "How FileForge handles the documents you convert, with and without an account, and how to delete them.",
  alternates: { canonical: "/file-handling" },
};

/** Every statement here describes current code. Keep it in step with lib/conversions.ts and lib/conversionStorage.ts. */
export default function FileHandlingPage() {
  return (
    <PolicyPage
      title="What happens to your files"
      intro="It depends on whether you are logged in when you convert."
      art={<FileCrossing />}
    >
      <section className="relative lg:min-h-60">
        <h2>Without an account</h2>
        <NothingKept />
        <p>
          Your file is uploaded to our server, read in memory for the preview, and uploaded again
          with your changes when you download. We don’t save any of it. While you edit, your own
          browser holds the file, your changes and anything you add, and clears them when you download. If you never
          do, they are cleared the next time you use the converter after a day.
        </p>
      </section>

      <section className="relative lg:min-h-60">
        <h2>With an account</h2>
        <KeptSheets />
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

      <section className="relative lg:min-h-60">
        <h2>Deleting things</h2>
        <BinnedSheet />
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
            and everything goes: files, history, templates, sessions and API keys.
          </li>
          <li>Files aren’t deleted on a timer. They stay until you do one of the above.</li>
        </ul>
      </section>

      <section className="relative lg:min-h-60">
        <h2>Limits</h2>
        <SizeLimit />
        <p>
          Files can be up to {MAX_UPLOAD_LABEL}. To keep the converter available to everyone, we
          limit how many requests one IP address can make per minute.
        </p>
      </section>
    </PolicyPage>
  );
}
