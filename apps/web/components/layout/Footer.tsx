import Link from "next/link";
import Logo from "@/components/layout/Logo";
import { homeSection } from "@/lib/siteLinks";
import { TOOLS, toolName, type Tool } from "@/lib/tools";

const toolLink = (t: Tool) => ({ label: toolName(t), href: `/tools/${t.slug}` });

export default function Footer({ signedIn }: { signedIn: boolean }) {
  const columns = [
    { title: "From PDF", links: TOOLS.filter((t) => t.from === "pdf").map(toolLink) },
    { title: "To PDF", links: TOOLS.filter((t) => t.to === "pdf").map(toolLink) },
    {
      title: "FileForge",
      links: [
        { label: "All conversions", href: "/tools" },
        { label: "Pricing", href: homeSection("pricing", signedIn) },
        { label: "What happens to your files", href: "/file-handling" },
        { label: "API documentation", href: "/docs" },
        ...(signedIn
          ? [{ label: "Dashboard", href: "/dashboard" }]
          : [
              { label: "Log in", href: "/login" },
              { label: "Create account", href: "/signup" },
            ]),
      ],
    },
  ];

  return (
    <footer className="mt-auto border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1.3fr]">
        <div className="col-span-2 md:col-span-1">
          <Logo />
          <p className="mt-3 text-sm text-ink-muted">© {new Date().getFullYear()} FileForge</p>
        </div>
        {columns.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <h2 className="mb-2 text-sm font-semibold text-ink">{c.title}</h2>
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
