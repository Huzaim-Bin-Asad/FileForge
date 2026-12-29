/**
 * Shown while a workspace page queries the database. Used by per-page
 * loading.tsx files, not one for the whole group: a loading state above
 * /convert would stream first and turn its redirect into a late client-side
 * one, replacing the page after someone had started using it.
 */
export default function PageLoading() {
  return (
    <div role="status">
      <span className="sr-only">Loading…</span>
      <div aria-hidden="true">
        <div className="h-9 w-48 rounded-lg bg-hover" />
        <div className="mt-3 h-5 w-72 max-w-full rounded-lg bg-hover" />
        <div className="mt-8 h-1 overflow-hidden rounded-full bg-hover">
          <div className="progress-bar h-full w-2/7 rounded-full bg-ember" />
        </div>
        <div className="mt-5 h-72 rounded-xl border border-line bg-surface-elevated" />
      </div>
    </div>
  );
}
