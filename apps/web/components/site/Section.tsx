import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Section({
  id,
  title,
  intro,
  className,
  children,
}: {
  id: string;
  title: string;
  intro?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("border-t border-line", className)}>
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <h2 id={`${id}-title`} className="reveal type-wide max-w-2xl text-3xl leading-tight font-bold text-ink sm:text-4xl">
          {title}
        </h2>
        {intro ? <p className="reveal mt-4 max-w-2xl text-lg leading-relaxed text-ink-muted">{intro}</p> : null}
        <div className="mt-10 sm:mt-12">{children}</div>
      </div>
    </section>
  );
}

/** Title block for a standalone public page. */
export function PageHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header>
      <h1 className="type-wide text-4xl leading-[1.08] font-bold text-ink sm:text-5xl">{title}</h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-ink-muted">{children}</p>
    </header>
  );
}
