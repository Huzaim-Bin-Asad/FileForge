import type { Metadata } from "next";
import Link from "next/link";
import { BinnedSheet, KeptSheets, LockedSheet, NothingKept } from "@/components/site/PolicyArt";
import PolicyPage, { policyLink as link } from "@/components/site/PolicyPage";
import { POLICIES_UPDATED, PRIVACY_EMAIL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy policy | FileForge",
  description: "What FileForge stores about you, why, who else handles it, and how to delete it.",
  alternates: { canonical: "/privacy" },
};

/** Every statement here describes current code. Keep it in step with lib/db/schema.ts and the services the app calls. */
export default function PrivacyPage() {
  return (
    <PolicyPage
      title="Privacy policy"
      intro={`What we store about you, why, and how to get rid of it. Last updated ${POLICIES_UPDATED}.`}
      art={<LockedSheet />}
    >
      <section>
        <h2>The short version</h2>
        <p>
          You can convert files without an account, and we don’t keep them. With an account, we store
          what is needed to run it and to let you download your files again. We don’t show ads, use
          analytics or sell your data.
        </p>
      </section>

      <section className="relative lg:min-h-60">
        <h2>Without an account</h2>
        <NothingKept />
        <p>
          Your file is converted in memory and sent back, and neither copy is saved. We use your IP
          address to limit how many requests one visitor can make. That count is held in memory for
          a short time and isn’t written to our database.
        </p>
        <p className="mt-3">
          While you preview a file, your own browser keeps it and your changes, with or without an
          account. The{" "}
          <Link href="/cookies" className={link}>
            cookie policy
          </Link>{" "}
          says what is kept and when it is cleared.
        </p>
      </section>

      <section className="relative lg:min-h-60">
        <h2>With an account</h2>
        <KeptSheets />
        <p className="mb-3">We store:</p>
        <ul>
          <li>Your email address, and your name and profile picture if you add them.</li>
          <li>
            Your password as a one-way hash, which we can’t turn back into the password. If you turn
            on two-factor login, its secret is stored encrypted.
          </li>
          <li>
            The files you convert, their results, and details such as filename, formats, size and
            time. Failed attempts are listed too.
          </li>
          <li>
            Templates you save: their name, file format, and settings such as fonts, colors and
            margins. If you start one from a file, we read its look and don’t keep the file.
          </li>
          <li>Your collections, custom colors and API key names. The keys themselves are stored as hashes.</li>
          <li>Usage totals, such as how many files you have converted and how long they took.</li>
          <li>When you logged in, and when an API key was last used.</li>
        </ul>
        <p className="mt-3">
          If you sign in with Google, we receive your name, email address, profile picture link and
          Google account ID. We keep all of those except the picture link. We never see your Google
          password.
        </p>
      </section>

      <section>
        <h2>What we use it for</h2>
        <p>
          To convert your files, show you your history, keep your account secure and stop abuse. We
          email you codes, password resets and security notices. We don’t send marketing email.
        </p>
      </section>

      <section>
        <h2>Who else handles it</h2>
        <ul>
          <li>Vercel hosts the site and stores your files. Its request logs can include your IP address and browser.</li>
          <li>Neon hosts the database that holds your account details and history.</li>
          <li>Google handles sign-in if you choose it, and delivers the emails we send.</li>
        </ul>
        <p className="mt-3">
          These companies may process data outside your country. We don’t pass your files to any other
          conversion service.
        </p>
      </section>

      <section className="relative lg:min-h-60">
        <h2>How long we keep it</h2>
        <BinnedSheet />
        <p>
          Account data and files stay until you delete them. You can delete one conversion from your{" "}
          <Link href="/history" prefetch={false} className={link}>
            history
          </Link>
          , a template from your{" "}
          <Link href="/templates" prefetch={false} className={link}>
            templates
          </Link>
          , or your whole account in{" "}
          <Link href="/profile?tab=danger" prefetch={false} className={link}>
            settings
          </Link>
          , which removes your details, files, templates and keys. Deactivating an account only pauses it and
          deletes nothing. Copies may remain for a limited time in our providers’ logs and backups.
        </p>
      </section>

      <section>
        <h2>Your choices</h2>
        <p>
          You can download your files, change your name or email, and delete your data from inside
          your account. Depending on where you live, the law may also give you the right to ask for a
          copy of your data, have it corrected, or complain to a data protection authority.
        </p>
      </section>

      <section>
        <h2>Related pages</h2>
        <p>
          <Link href="/file-handling" className={link}>
            What happens to your files
          </Link>{" "}
          covers uploads in more detail. The{" "}
          <Link href="/cookies" className={link}>
            cookie policy
          </Link>{" "}
          lists every cookie and what is saved in your browser. If this policy changes, we’ll update the date at the top.
        </p>
      </section>

      {PRIVACY_EMAIL ? (
        <section>
          <h2>Contact</h2>
          <p>
            For questions or requests about your data, write to{" "}
            <a href={`mailto:${PRIVACY_EMAIL}`} className={link}>
              {PRIVACY_EMAIL}
            </a>
            .
          </p>
        </section>
      ) : null}
    </PolicyPage>
  );
}
