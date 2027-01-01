import type { ReactNode } from "react";
import { Download } from "lucide-react";
import { FormatPair } from "@/components/convert/FormatIcon";
import { iconButtonClass } from "@/components/ui/Button";
import { relativeTime } from "@/lib/dashboard/stats";
import { FORMAT_NAMES } from "@/lib/tools";

export interface ConversionRowData {
  id: string;
  originalFilename: string;
  sourceFormat: string;
  targetFormat: string;
  createdAt: string | Date;
  hasFile: boolean;
}

/** One saved conversion. The same row everywhere: dashboard, convert, history, collections. */
export default function ConversionRow({
  item,
  note,
  actions,
}: {
  item: ConversionRowData;
  /** Extra text after the time, e.g. the collection name. */
  note?: ReactNode;
  actions?: ReactNode;
}) {
  const target = FORMAT_NAMES[item.targetFormat] ?? item.targetFormat;
  return (
    <li className="row-in flex min-h-16 items-center gap-x-4 gap-y-1 py-2.5">
      <FormatPair from={item.sourceFormat} to={item.targetFormat} className="hidden sm:inline-flex" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium text-ink" title={item.originalFilename}>
          {item.originalFilename}
        </p>
        <p className="truncate text-sm text-ink-muted">
          <span className="sm:hidden">To {target} · </span>
          {/* Relative times are computed on both server and client, a moment apart. */}
          <span suppressHydrationWarning>{relativeTime(new Date(item.createdAt))}</span>
          {note}
        </p>
      </div>
      <div className="-mr-2 flex shrink-0 items-center">
        {item.hasFile ? (
          <a
            href={`/api/conversions/${item.id}/download`}
            aria-label={`Download ${item.originalFilename} as ${target}`}
            title={`Download as ${target}`}
            className={iconButtonClass}
          >
            <Download className="h-4.5 w-4.5" aria-hidden="true" />
          </a>
        ) : null}
        {actions}
      </div>
    </li>
  );
}
