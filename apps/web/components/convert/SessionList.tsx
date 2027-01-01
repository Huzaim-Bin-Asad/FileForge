import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { SessionSummary } from "@/lib/convertSessions";
import { relativeTime } from "@/lib/dashboard/stats";

function sessionTitle(s: SessionSummary): string {
  if (!s.firstFilename) return "Untitled session";
  return s.attempts > 1 ? `${s.firstFilename} + ${s.attempts - 1} more` : s.firstFilename;
}

/** Links to /convert/{id} for each session — used on the convert page and /convert/sessions. */
export default function SessionList({ sessions }: { sessions: SessionSummary[] }) {
  return (
    <ul className="-mx-2 -my-1">
      {sessions.map((s) => (
        <li key={s.id}>
          <Link
            href={`/convert/${s.id}`}
            className="flex min-h-14 items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-hover"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium text-ink">{sessionTitle(s)}</p>
              <p className="text-sm text-ink-muted">
                {s.attempts} {s.attempts === 1 ? "conversion" : "conversions"}
                {s.completed < s.attempts ? `, ${s.attempts - s.completed} not completed` : ""} ·{" "}
                {relativeTime(s.updatedAt)}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
