import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { FormatPair, FormatTag } from "@/components/convert/FormatIcon";
import { FORMAT_NAMES, TOOLS, toolName } from "@/lib/tools";

const GROUPS = Object.entries(FORMAT_NAMES).map(([ext, name]) => ({
  ext,
  name,
  tools: TOOLS.filter((t) => t.from === ext),
}));

/** Every conversion on one screen: what you have down the side, what you need along each row. */
export function ToolIndex() {
  return (
    <ul className="border-t-2 border-ink">
      {GROUPS.map((group) => (
        <li
          key={group.ext}
          className="unfold-row grid gap-x-8 gap-y-1.5 border-b border-line-strong py-3 sm:gap-y-3 sm:py-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-center"
        >
          <h3 className="type-display text-2xl text-ink sm:text-4xl">From {group.name}</h3>
          <ul className="grid grid-cols-7 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
            {group.tools.map((t) => (
              <li key={t.slug}>
                <Link
                  href={`/tools/${t.slug}`}
                  prefetch={false}
                  className="wipe wipe-ember flex min-h-11 items-center gap-2 rounded-lg text-[15px] sm:inline-flex sm:border sm:border-line-strong sm:px-2.5 font-medium text-ink"
                >
                  <FormatTag ext={t.to} className="h-8 w-full text-[13px] sm:h-5.5 sm:w-10 sm:text-xs" />
                  <span className="sr-only sm:not-sr-only">
                    <span className="sr-only">{group.name} to </span>
                    {FORMAT_NAMES[t.to]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/** Every conversion FileForge does, each with what comes out the other side. */
export default function ToolDirectory() {
  return (
    <>
      <nav aria-label="Jump to a format" className="mb-8 grid grid-cols-8 gap-1.5 sm:mb-14 sm:flex sm:flex-wrap sm:gap-2">
        {GROUPS.map((group) => (
          <a
            key={group.ext}
            href={`#from-${group.ext}`}
            className="wipe flex min-h-11 items-center gap-2 rounded-lg sm:inline-flex sm:border sm:border-line-strong sm:bg-surface-elevated sm:px-2.5 text-[15px] font-medium text-ink"
          >
            <FormatTag ext={group.ext} className="h-8 w-full text-[13px] sm:h-5.5 sm:w-10 sm:text-xs" />
            <span className="sr-only sm:not-sr-only">From {group.name}</span>
          </a>
        ))}
      </nav>
      <div className="grid gap-x-12 gap-y-9 sm:gap-y-16 lg:grid-cols-2">
        {GROUPS.map((group) => (
          <section key={group.ext} id={`from-${group.ext}`} className="min-w-0 scroll-mt-20 sm:scroll-mt-28">
            <h2 className="type-display pb-2.5 text-[1.75rem] sm:pb-4 sm:text-4xl text-ink">From {group.name}</h2>
            <ul className="border-t-2 border-ink">
              {group.tools.map((t) => (
                <li key={t.slug} className="unfold-row border-b border-line-strong">
                  <Link
                    href={`/tools/${t.slug}`}
                    prefetch={false}
                    className="wipe wipe-ember group flex min-h-16 items-center gap-3.5 py-2.5 text-ink sm:min-h-24 sm:gap-6 sm:py-4"
                  >
                    <FormatPair
                      from={t.from}
                      to={t.to}
                      className="ease-out-soft group-hover:[&>span]:outline-2 group-hover:[&>span]:outline-white motion-safe:transition-transform motion-safe:duration-400 sm:group-hover:translate-x-4"
                    />
                    <span className="min-w-0 flex-1 ease-out-soft motion-safe:transition-transform motion-safe:duration-400 sm:group-hover:translate-x-4">
                      <span className="block font-semibold sm:text-lg">{toolName(t)}</span>
                      <span className="mt-0.5 block text-sm sm:text-[15px] text-ink-muted transition-colors group-hover:text-on-ember">
                        {t.summary}
                      </span>
                    </span>
                    <ArrowRight
                      className="hidden h-6 w-6 shrink-0 ease-out-soft motion-safe:transition-transform motion-safe:duration-400 sm:block sm:group-hover:-translate-x-4"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
