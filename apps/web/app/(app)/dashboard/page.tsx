import { redirect } from "next/navigation";
import { count, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { conversions } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { CONVERSION_PAIRS } from "@/lib/converters/catalog";
import { getDashboardData } from "@/lib/dashboard/queries";
import { parseRange, RANGE_OPTIONS } from "@/lib/dashboard/range";
import { formatBytes, formatDurationMs } from "@/lib/dashboard/stats";
import { getCurrentBillingPeriodUsage } from "@/lib/usage";
import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import DashboardFilters from "@/components/dashboard/DashboardFilters";
import StatRow from "@/components/dashboard/StatRow";
import VolumeChart from "@/components/dashboard/VolumeChart";
import { BreakdownPanel, RecentPanel } from "@/components/dashboard/Panels";
import { ButtonLink } from "@/components/ui/Button";
import Card, { EmptyState } from "@/components/ui/Card";
import TextLink from "@/components/ui/TextLink";

export const metadata = {
  title: "Dashboard | FileForge",
};

const FORMAT_OPTIONS = CONVERSION_PAIRS.map((p) => ({
  type: p.type,
  label: `${p.labels[p.extensions[0]]} & ${p.labels[p.extensions[1]]}`,
}));

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; format?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/dashboard");
  }

  const params = await searchParams;
  const rangeKey = parseRange(params.range);
  const format = FORMAT_OPTIONS.some((f) => f.type === params.format) ? params.format! : null;

  const [[{ value: lifetimeTotal }], data, { usage }] = await Promise.all([
    db.select({ value: count() }).from(conversions).where(eq(conversions.userId, user.id)),
    getDashboardData(user.id, rangeKey, format),
    getCurrentBillingPeriodUsage(user.id),
  ]);

  const rangeLabel = RANGE_OPTIONS.find((o) => o.key === rangeKey)!.description;
  const attempts = data.jobs.completed + data.jobs.failed;
  const successRate = attempts === 0 ? null : (data.jobs.completed / attempts) * 100;

  const stats = [
    {
      label: "Conversions",
      value: data.totals.count.toLocaleString("en-US"),
      current: data.totals.count,
      previous: data.totals.prevCount,
      hint: "all time",
    },
    {
      label: "Data converted",
      value: formatBytes(Math.round(data.totals.bytes)),
      current: data.totals.bytes,
      previous: data.totals.prevBytes,
      hint: "all time",
    },
    {
      label: "Succeeded",
      value: successRate === null ? "–" : `${successRate.toFixed(successRate === 100 ? 0 : 1)}%`,
      hint: attempts === 0 ? "no attempts yet" : `${data.jobs.completed} of ${attempts} attempts`,
    },
    {
      label: "Average time",
      value:
        data.jobs.avgProcessingMs === null
          ? "–"
          : formatDurationMs(Math.round(data.jobs.avgProcessingMs)),
      hint: "per conversion",
    },
  ];

  if (lifetimeTotal === 0) {
    return (
      <WorkspaceShell title="Dashboard">
        <EmptyState
          title="Convert your first file"
          action={
            <ButtonLink href="/convert" prefetch={false}>
              Open the converter
            </ButtonLink>
          }
        >
          Your totals, trends and recent files will show up here afterwards.
        </EmptyState>
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      title="Dashboard"
      subtitle={rangeLabel}
      action={<DashboardFilters range={rangeKey} format={format} formats={FORMAT_OPTIONS} />}
    >
      <div className="flex flex-col gap-5">
        <Card className="p-0 sm:p-0">
          <StatRow stats={stats} />
          <div className="border-t border-line p-5 sm:p-6">
            <VolumeChart series={data.series} bucket={data.range.bucket} />
          </div>
        </Card>

        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
          <RecentPanel recent={data.recent} />
          <BreakdownPanel breakdown={data.breakdown} />
        </div>

        <p className="text-sm text-ink-muted">
          This calendar month: {usage.file_processed.amount.toLocaleString("en-US")} files,{" "}
          {usage.api_request.amount.toLocaleString("en-US")} API requests,{" "}
          {formatBytes(usage.bandwidth.amount)} transferred.{" "}
          <TextLink href="/profile?tab=billing">See usage</TextLink>
        </p>
      </div>
    </WorkspaceShell>
  );
}
