import { cn } from "@/lib/utils";

export interface Stat {
  label: string;
  value: string;
  /** Shown when there is no previous period to compare with. */
  hint?: string;
  current?: number;
  previous?: number | null;
}

function comparison(current: number, previous: number): string {
  if (previous === 0) return current === 0 ? "no change" : "none in the period before";
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return "same as the period before";
  return `${Math.abs(pct)}% ${pct > 0 ? "more" : "less"} than the period before`;
}

/** Headline figures in one ruled strip, two across on phones. */
export default function StatRow({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 lg:grid-cols-4">
      {stats.map((s, i) => (
        <div
          key={s.label}
          className={cn(
            "min-w-0 border-line p-3.5 sm:p-6",
            i % 2 === 1 && "border-l",
            i >= 2 && "border-t lg:border-t-0",
            i === 2 && "lg:border-l"
          )}
        >
          <dt className="text-sm text-ink-muted">{s.label}</dt>
          <dd>
            <span
              key={s.value}
              style={{ animationDelay: `${i * 50}ms` }}
              className="row-in type-display mt-1 mb-1 block text-3xl sm:my-2 text-ink sm:text-5xl"
            >
              {s.value}
            </span>
            <span className="mt-1 block text-sm text-ink-muted">
              {s.current !== undefined && s.previous != null ? comparison(s.current, s.previous) : s.hint}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
