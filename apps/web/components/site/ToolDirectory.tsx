import Link from "next/link";
import { FormatPair } from "@/components/convert/FormatIcon";
import { TOOLS, toolName, type Tool } from "@/lib/tools";

const GROUPS: { title: string; tools: Tool[] }[] = [
  { title: "Out of PDF", tools: TOOLS.filter((t) => t.from === "pdf") },
  { title: "Into PDF", tools: TOOLS.filter((t) => t.to === "pdf") },
  { title: "Between Word and Markdown", tools: TOOLS.filter((t) => t.from !== "pdf" && t.to !== "pdf") },
];

/** Every conversion FileForge does, each with what comes out the other side. */
export default function ToolDirectory({ headingLevel = "h2" }: { headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel;
  return (
    <div className="grid gap-x-10 gap-y-12 lg:grid-cols-2">
      {GROUPS.map((group) => (
        <section key={group.title} className="min-w-0 last:lg:col-span-2">
          <Heading className="pb-3 text-lg font-semibold text-ink">{group.title}</Heading>
          <ul className={group.tools.length === 2 ? "grid gap-x-10 border-t border-line lg:grid-cols-2" : "border-t border-line"}>
            {group.tools.map((t) => (
              <li key={t.slug} className="unfold-row border-b border-line">
                <Link
                  href={`/tools/${t.slug}`}
                  prefetch={false}
                  className="group flex min-h-18 items-center gap-4 py-3 transition-colors hover:bg-hover"
                >
                  <FormatPair from={t.from} to={t.to} />
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink underline-offset-3 group-hover:underline">
                      {toolName(t)}
                    </span>
                    <span className="block text-sm text-ink-muted">{t.summary}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
