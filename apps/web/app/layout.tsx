import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Archivo, Geist_Mono } from "next/font/google";
import "./globals.css";

/**
 * Applies a saved dark/custom appearance before first paint, so the app
 * shell doesn't flash light-then-dark on load. Deliberately tiny inline JS,
 * not a lib/appearance.ts import — it has to run synchronously, before any
 * bundle exists. It only sets the three highest-impact properties directly;
 * the derived ones (--surface-elevated, --ember-deep, --ember-soft) are
 * filled in a moment later by AppearanceProvider once React mounts — a
 * one-frame gap on just those, not a flash of the wrong theme.
 * Marketing/auth pages are always light, so it does nothing outside the
 * signed-in app's paths (ForceLightTheme covers client-side navigation).
 *
 * next/script `beforeInteractive` injects this into the initial HTML.
 * A raw <script> inside the layout is part of the React tree, and React
 * refuses to execute those on the client (and warns about it).
 */
const THEME_BOOT_SCRIPT = `(function(){try{
  if(!/^\\/(dashboard|convert|history|collections|templates|preview|api-keys|profile)(\\/|$)/.test(location.pathname))return;
  var t=localStorage.getItem("ff-theme");
  if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t);
  var raw=localStorage.getItem("ff-appearance-colors");
  if(raw){var c=JSON.parse(raw);if(c&&c.background&&c.accent&&c.text){
    document.documentElement.setAttribute("data-theme","light");
    var s=document.documentElement.style;
    s.setProperty("--surface",c.background);
    s.setProperty("--ember",c.accent);
    s.setProperty("--ink",c.text);
  }}
}catch(e){}})();`;

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: "FileForge | Convert documents between PDF, Word, Excel and more",
  description:
    "Convert between PDF, Word, Excel, PowerPoint, EPUB, HTML, Markdown and plain text. Free, up to 4 MB per file, no account needed.",
  openGraph: { siteName: "FileForge", type: "website" },
};

/** Light whatever the phone is set to. The app's own dark theme overrides this in globals.css. */
export const viewport: Viewport = { colorScheme: "only light" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      // The inline theme script below sets data-theme/style on <html> before
      // hydration, so the server and client attributes intentionally differ.
      suppressHydrationWarning
      className={`${archivo.variable} ${geistMono.variable} h-full bg-surface antialiased`}
    >
      <body className="flex min-h-full flex-col bg-surface text-ink">
        <Script id="ff-theme-boot" strategy="beforeInteractive">
          {THEME_BOOT_SCRIPT}
        </Script>
        {children}
      </body>
    </html>
  );
}
