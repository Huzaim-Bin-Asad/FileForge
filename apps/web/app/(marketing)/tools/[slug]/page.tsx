import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Minus } from "lucide-react";
import QuickConvert from "@/components/convert/QuickConvert";
import { FormatPair } from "@/components/convert/FormatIcon";
import { getSessionUser } from "@/lib/auth/session";
import { FORMAT_NAMES, TOOLS, getTool, toolName } from "@/lib/tools";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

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

  const reverse = TOOLS.find((t) => t.from === tool.to && t.to === tool.from)!;
  const related = [
    reverse,
    ...TOOLS.filter((t) => t.from === tool.from && t !== tool),
    ...TOOLS.filter((t) => t.to === tool.to && t !== tool),
  ].slice(0, 6);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
      <div className="grid items-center gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
        <div>
          <h1 className="type-wide text-4xl leading-[1.06] font-bold text-ink sm:text-5xl">
            Convert {FORMAT_NAMES[tool.from]} to {FORMAT_NAMES[tool.to]}
          </h1>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-ink-muted">
            {tool.summary} Free, with no account.
          </p>
        </div>
        {/* Keyed so a half-finished conversion doesn't follow you to another tool. */}
        <QuickConvert key={tool.slug} from={tool.from} to={tool.to} signedIn={user !== null} />
      </div>

      <div className="mt-16 grid gap-10 border-t border-line pt-12 md:grid-cols-2 lg:gap-14">
        <section aria-labelledby="kept">
          <h2 id="kept" className="text-xl font-semibold text-ink">
            What carries over
          </h2>
          <ul className="mt-4 space-y-3">
            {tool.kept.map((item) => (
              <li key={item} className="flex gap-3 text-ink">
                <Check className="mt-1 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="not-kept">
          <h2 id="not-kept" className="text-xl font-semibold text-ink">
            What doesn’t
          </h2>
          <ul className="mt-4 space-y-3">
            {tool.notKept.map((item) => (
              <li key={item} className="flex gap-3 text-ink">
                <Minus className="mt-1 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="related" className="mt-14 border-t border-line pt-12">
        <h2 id="related" className="text-xl font-semibold text-ink">
          Related conversions
        </h2>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {related.map((t) => (
            <li key={t.slug}>
              <Link
                href={`/tools/${t.slug}`}
                className="group flex min-h-14 items-center gap-3 rounded-lg border border-line bg-surface-elevated px-3 font-medium text-ink transition-colors hover:border-line-strong hover:bg-hover"
              >
                <FormatPair from={t.from} to={t.to} />
                {toolName(t)}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
