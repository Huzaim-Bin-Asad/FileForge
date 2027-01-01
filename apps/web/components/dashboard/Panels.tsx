import Card, { CardHeader } from "@/components/ui/Card";
import TextLink from "@/components/ui/TextLink";
import ConversionRow from "@/components/workspace/ConversionRow";
import type { DashboardData } from "@/lib/dashboard/queries";
import { cn } from "@/lib/utils";

/** Horizontal bars, one hue, sorted high→low; "Other" is the recessive gray. */
export function BreakdownPanel({ breakdown }: { breakdown: DashboardData["breakdown"] }) {
  const max = Math.max(1, ...breakdown.map((b) => b.count));

  return (
    <Card>
      <CardHeader title="By format" />
      {breakdown.length === 0 ? (
        <p className="text-ink-muted">Nothing converted in this period.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {breakdown.map((b) => (
            <li key={b.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate text-ink">{b.label}</span>
                <span className="shrink-0 font-semibold text-ink tabular-nums">{b.count}</span>
              </div>
              <div className="mt-1.5 h-2 rounded-xs bg-hover" aria-hidden="true">
                <div
                  className={cn("grow-x h-full rounded-xs", b.label === "Other" ? "bg-line-strong" : "bg-ember")}
                  style={{ width: `${Math.max(2, (b.count / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function RecentPanel({ recent }: { recent: DashboardData["recent"] }) {
  return (
    <Card>
      <CardHeader title="Recent files" action={<TextLink href="/history">View all</TextLink>} />
      {recent.length === 0 ? (
        <p className="text-ink-muted">Nothing converted in this period.</p>
      ) : (
        <ul className="-my-2.5 divide-y divide-line">
          {recent.map((r) => (
            <ConversionRow key={r.id} item={r} />
          ))}
        </ul>
      )}
    </Card>
  );
}
