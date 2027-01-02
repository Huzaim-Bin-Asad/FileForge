import type { Metadata } from "next";
import Link from "next/link";
import { CookiePlate, FourCookies, ThemeWindow } from "@/components/site/PolicyArt";
import PolicyPage, { policyLink as link } from "@/components/site/PolicyPage";
import { POLICIES_UPDATED } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Cookie policy | FileForge",
  description: "Every cookie FileForge sets and what it saves in your browser, what each is for and how long it lasts.",
  alternates: { canonical: "/cookies" },
};

interface Stored {
  name: string;
  lasts: string;
  use: string;
}

/** Keep in step with lib/auth/session.ts and app/api/auth/google/route.ts. */
const COOKIES: Stored[] = [
  { name: "ff_access", lasts: "15 minutes", use: "Shows that you are logged in. It is renewed while you use the site." },
  { name: "ff_refresh", lasts: "30 days", use: "Keeps you logged in between visits. Each renewal starts the 30 days again." },
  { name: "ff_google_oauth_state", lasts: "10 minutes", use: "Checks that a Google sign-in was started by you. Removed when it finishes." },
  { name: "ff_google_oauth_next", lasts: "10 minutes", use: "Remembers which page to open after a Google sign-in. Removed when it finishes." },
];

/** Keep in step with lib/appearance.ts. */
const LOCAL_STORAGE: Stored[] = [
  { name: "ff-theme", lasts: "Until you clear it", use: "Whether you chose the light or dark theme." },
  { name: "ff-appearance-colors", lasts: "Until you reset your colors or clear it", use: "A copy of your custom colors, so pages don’t flash the default ones first." },
];

/** Keep in step with lib/preview/store.ts. */
const PREVIEW_STORAGE: Stored[] = [
  {
    name: "fileforge-previews",
    lasts: "Until you download",
    use: "The file you are converting, your changes, the style you chose, and any pictures or PDFs you added.",
  },
];

export default function CookiesPage() {
  return (
    <PolicyPage
      title="Cookie policy"
      intro={`FileForge uses cookies to log you in, and for nothing else. Last updated ${POLICIES_UPDATED}.`}
      art={<CookiePlate />}
    >
      <section>
        <h2>The short version</h2>
        <p>
          If you convert files without logging in, we don’t set any cookies. There are no
          advertising, analytics or tracking cookies, ours or anyone else’s. While you preview a
          file, your browser keeps a copy of it so your changes aren’t lost.
        </p>
      </section>

      <section className="relative lg:min-h-60">
        <h2>Cookies we set</h2>
        <FourCookies />
        <StoredItems items={COOKIES} />
        <p className="mt-4">
          The first two are set when you log in and removed when you log out. The other two are set
          only if you use the Google button. Scripts on the page can’t read any of them.
        </p>
      </section>

      <section className="relative lg:min-h-60">
        <h2>Saved in your browser</h2>
        <ThemeWindow />
        <p className="mb-4">
          Some things are saved in your browser’s own storage, on your device. That works a little
          like a cookie, but isn’t sent to us with each request.
        </p>
        <h3 className="mb-1 font-semibold text-ink">Files you preview</h3>
        <p className="mb-4">
          This happens with or without an account, so you can reload the page, go back or log in
          without losing your work.
        </p>
        <StoredItems items={PREVIEW_STORAGE} />
        <p className="mt-4 mb-6">
          If you change something after downloading, it is saved again. If you never download, it is
          cleared the next time you open a converter after a day. A password you set for a PDF is
          never saved. On a shared computer, download your file or clear this site’s data when you
          finish.
        </p>
        <h3 className="mb-1 font-semibold text-ink">Appearance settings</h3>
        <p className="mb-4">Nothing is saved for these until you log in and change how the app looks.</p>
        <StoredItems items={LOCAL_STORAGE} />
      </section>

      <section>
        <h2>Google sign-in</h2>
        <p>
          The Google button takes you to Google’s own site, where Google sets its own cookies under
          its own policy. Nothing loads from Google until you press it.
        </p>
      </section>

      <section>
        <h2>Turning them off</h2>
        <p>
          You can delete or block cookies in your browser’s settings. Converting without an account
          will still work if you block only cookies, but you won’t be able to log in. If you block
          all site storage, the preview can’t open. For everything else we store, read the{" "}
          <Link href="/privacy" className={link}>
            privacy policy
          </Link>
          .
        </p>
      </section>
    </PolicyPage>
  );
}

function StoredItems({ items }: { items: Stored[] }) {
  return (
    <dl className="max-w-2xl border-t-2 border-ink">
      {items.map((item) => (
        <div key={item.name} className="border-b border-line-strong py-3">
          <dt className="flex flex-wrap items-baseline justify-between gap-x-4">
            <code className="font-mono text-sm font-semibold text-ink">{item.name}</code>
            <span className="text-sm">{item.lasts}</span>
          </dt>
          <dd className="mt-1 text-base">{item.use}</dd>
        </div>
      ))}
    </dl>
  );
}
