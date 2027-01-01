import Link from "next/link";
import Logo from "@/components/layout/Logo";
import { TOOLS } from "@/lib/tools";

export default function Footer({ signedIn }: { signedIn: boolean }) {
  const columns = [
    {
      title: "FileForge",
      links: [
        { label: "All conversions", href: "/tools" },
        { label: "API documentation", href: "/docs" },
      ],
    },
    {
      title: "Privacy",
      links: [
        { label: "What happens to your files", href: "/file-handling" },
        { label: "Privacy policy", href: "/privacy" },
        { label: "Cookie policy", href: "/cookies" },
      ],
    },
    {
      title: "Account",
      links: signedIn
        ? [{ label: "Dashboard", href: "/dashboard" }]
        : [
            { label: "Log in", href: "/login" },
            { label: "Create account", href: "/signup" },
          ],
    },
  ];

  return (
    <footer className="on-ink mt-auto border-t border-line">
      <div className="mx-auto grid max-w-7xl grid-cols-[auto_auto] gap-x-6 gap-y-7 px-4 py-9 sm:gap-y-10 sm:px-8 sm:py-14 md:grid-cols-[1fr_auto_auto_auto] md:gap-x-10 lg:gap-x-20">
        <div className="col-span-2 md:col-span-1">
          <Logo />
          <p className="mt-3 max-w-80 sm:mt-4 sm:max-w-60 text-[15px] text-ink-muted">
            {TOOLS.length} document conversions, and a straight answer about what each one keeps.
          </p>
          <p className="mt-4 text-sm text-ink-muted">© {new Date().getFullYear()} FileForge</p>
        </div>
        {columns.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <h2 className="mb-1 text-sm font-semibold sm:mb-2 text-ink">{c.title}</h2>
            <ul>
              {c.links.map((l) => (
                <li key={l.label}>
                  <Link
                    href={l.href}
                    prefetch={false}
                    className="inline-flex min-h-8 items-center text-sm text-ink-muted underline-offset-3 hover:text-ink hover:underline"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
