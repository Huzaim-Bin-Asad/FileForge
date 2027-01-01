"use client";

import { useMemo, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { RANGE_OPTIONS, DEFAULT_RANGE, type RangeKey } from "@/lib/dashboard/range";
import Dropdown from "@/components/ui/Dropdown";
import Segmented from "@/components/ui/Segmented";

/** Short enough for five across on a phone; the page subtitle spells the range out. */
const SHORT_LABELS: Record<RangeKey, string> = {
  "7d": "7d",
  "30d": "30d",
  "90d": "90d",
  "12m": "12m",
  all: "All",
};

export interface FormatOption {
  type: string;
  label: string;
}

/**
 * One row of filters above the dashboard. Selection lives in the URL
 * (?range=…&format=…) so a view is shareable/bookmarkable and the server
 * page stays the single source of truth; the transition keeps the old
 * charts on screen (dimmed by the page) until the new data arrives.
 */
export default function DashboardFilters({
  range,
  format,
  formats,
}: {
  range: RangeKey;
  format: string | null;
  formats: FormatOption[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const formatOptions = useMemo(
    () => [{ value: "", label: "All formats" }, ...formats.map((f) => ({ value: f.type, label: f.label }))],
    [formats]
  );

  function update(key: "range" | "format", value: string | null) {
    const next = new URLSearchParams(searchParams.toString());
    if (value === null || (key === "range" && value === DEFAULT_RANGE)) next.delete(key);
    else next.set(key, value);
    const qs = next.toString();
    startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  return (
    <div className="relative flex w-full flex-wrap items-center gap-2 lg:w-auto" aria-busy={pending}>
      <Segmented
        label="Time range"
        value={range}
        options={RANGE_OPTIONS.map((o) => ({ value: o.key, label: SHORT_LABELS[o.key] }))}
        onChange={(v) => update("range", v)}
        className="w-full sm:w-auto"
      />
      <Dropdown
        id="dashboard-format"
        label="Conversion type"
        placeholder="All formats"
        value={format ?? ""}
        onChange={(v) => update("format", v || null)}
        options={formatOptions}
        className="flex-1 sm:w-52 sm:flex-none"
      />
      <span role="status" className="absolute -top-6 right-0">
        {pending ? <Loader2 className="h-4 w-4 animate-spin text-ink-muted" aria-label="Updating" /> : null}
      </span>
    </div>
  );
}
