import type { ReactNode } from "react";
import { container } from "@/components/site/Section";
import { cn } from "@/lib/utils";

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
    <div className="on-ink flex flex-1 items-center">
      <div className={cn(container, "grid items-center gap-5 py-6 sm:gap-8 sm:py-16 lg:grid-cols-2 lg:gap-16")}>
        <div className="mx-auto w-full max-w-md lg:mx-0 lg:max-w-none">
          <h1 className="unveil type-display text-4xl text-ink sm:text-6xl lg:text-8xl">{title}</h1>
          {subtitle ? <p className="mt-2 max-w-md sm:mt-4 sm:text-lg text-ink-muted">{subtitle}</p> : null}
        </div>
        <div className="on-paper dog-ear mx-auto w-full max-w-md rounded-xl bg-surface-elevated p-4 pt-9 sm:p-8 sm:pt-12 lg:mr-0">
          {children}
        </div>
      </div>
    </div>
  );
}
