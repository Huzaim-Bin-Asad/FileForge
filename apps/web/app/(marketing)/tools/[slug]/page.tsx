import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Minus } from "lucide-react";
import QuickConvert from "@/components/convert/QuickConvert";
import { FormatPair } from "@/components/convert/FormatIcon";
import { PageBand, container } from "@/components/site/Section";
import { getSessionUser } from "@/lib/auth/session";
import { listTemplatesOrNone } from "@/lib/templates";
import { FORMAT_NAMES, TOOLS, getTool, toolName } from "@/lib/tools";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tool = getTool((await params).slug);
  if (!tool) return {};
  return {
    title: `Convert ${toolName(tool)} free | FileForge`,
    description: `${tool.summary} Free, up to ${MAX_UPLOAD_LABEL}, no account needed.`,
    alternates: { canonical: `/tools/${tool.slug}` },
  };
}

export default async function ToolPage({ params }: Props) {
  const tool = getTool((await params).slug);
  if (!tool) notFound();
  const user = await getSessionUser();
  const templates = user ? await listTemplatesOrNone(user.id) : [];

  const reverse = TOOLS.find((t) => t.from === tool.to && t.to === tool.from);
  const related = [
    ...(reverse ? [reverse] : []),
    ...TOOLS.filter((t) => t.from === tool.from && t !== tool),
    ...TOOLS.filter((t) => t.to === tool.to && t !== tool),
  ].slice(0, 6);

  return (
    <>
      <PageBand
        title={`${FORMAT_NAMES[tool.from]} to ${FORMAT_NAMES[tool.to]}`}
        intro={`${tool.summary} Free, with no account.`}
      >
        {/* Keyed so a half-finished conversion doesn't follow you to another tool. */}
        <QuickConvert key={tool.slug} from={tool.from} to={tool.to} signedIn={user !== null} templates={templates} />
      </PageBand>

      <div className={cn(container, "py-9 sm:py-20")}>
        <div className="grid gap-8 sm:gap-12 md:grid-cols-2 lg:gap-16">
          <section aria-labelledby="kept">
            <h2 id="kept" className="type-display border-b-2 border-ink pb-3 text-[1.75rem] sm:pb-4 sm:text-4xl text-ink">
              What carries over
            </h2>
            <ul className="divide-y divide-line">
              {tool.kept.map((item) => (
                <li key={item} className="flex gap-3 py-2.5 text-[15px] text-ink sm:py-4 sm:text-base">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="not-kept">
            <h2 id="not-kept" className="type-display border-b-2 border-ink pb-3 text-[1.75rem] sm:pb-4 sm:text-4xl text-ink">
              What doesn’t
            </h2>
            <ul className="divide-y divide-line">
              {tool.notKept.map((item) => (
                <li key={item} className="flex gap-3 py-2.5 text-[15px] text-ink sm:py-4 sm:text-base">
                  <Minus className="mt-1 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section aria-labelledby="related" className="mt-10 sm:mt-20">
          <h2 id="related" className="type-display text-[1.75rem] sm:text-4xl text-ink">
            Related conversions
          </h2>
          <ul className="mt-4 grid gap-2 sm:mt-6 sm:gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((t) => (
              <li key={t.slug}>
                <Link
                  href={`/tools/${t.slug}`}
                  className="wipe group flex min-h-12 items-center gap-3 sm:min-h-16 sm:gap-4 rounded-lg border border-line bg-surface-elevated px-3 text-[15px] font-semibold text-ink sm:px-4 sm:text-base"
                >
                  <FormatPair from={t.from} to={t.to} />
                  {toolName(t)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
