import type { ReactNode } from "react";

export default function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-12 sm:py-20">
      <h1 className="type-wide text-3xl font-bold text-ink sm:text-4xl">{title}</h1>
      {subtitle ? <p className="mt-3 text-ink-muted">{subtitle}</p> : null}
      <div className="mt-8 rounded-xl border border-line-strong bg-surface-elevated p-5 sm:p-7">{children}</div>
    </div>
  );
}
