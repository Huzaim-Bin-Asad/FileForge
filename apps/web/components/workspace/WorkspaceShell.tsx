import type { ReactNode } from "react";

/**
 * Page header for a workspace page. The surrounding chrome (sidebar, bars,
 * container) lives in app/(app)/layout.tsx — this is just the title row plus
 * the page's content.
 */
export default function WorkspaceShell({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 sm:gap-y-4">
        <div className="min-w-0 max-w-xl">
          <h1 className="type-display text-3xl break-words text-ink sm:text-5xl">{title}</h1>
          {subtitle ? <p className="mt-1.5 text-[15px] break-words sm:mt-2.5 sm:text-base text-ink-muted">{subtitle}</p> : null}
        </div>
        {action}
      </header>
      <div className="mt-4 sm:mt-8">{children}</div>
    </div>
  );
}
