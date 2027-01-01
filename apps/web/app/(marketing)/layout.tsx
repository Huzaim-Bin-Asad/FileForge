import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import Toaster from "@/components/ui/Toaster";
import { getSessionUser } from "@/lib/auth/session";
import ForceLightTheme from "@/components/appearance/ForceLightTheme";

export default async function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const signedIn = (await getSessionUser()) !== null;

  return (
    <>
      <ForceLightTheme />
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-ink px-4 py-2 text-surface-elevated focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <Navbar signedIn={signedIn} />
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {children}
      </main>
      <Footer signedIn={signedIn} />
      <Toaster />
    </>
  );
}
