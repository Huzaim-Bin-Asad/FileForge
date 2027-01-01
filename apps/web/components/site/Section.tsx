import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONES = {
  paper: "bg-surface",
  ink: "on-ink",
};

/** Page width and side padding shared by every public page. */
export const container = "mx-auto w-full max-w-7xl px-4 sm:px-8";

/** One full-width band of a public page. */
export function Section({
  id,
  title,
  intro,
  tone = "paper",
  split,
  children,
}: {
  id: string;
  title: string;
  intro?: ReactNode;
  tone?: keyof typeof TONES;
  /** Puts the title beside the content on wide screens instead of above it. */
  split?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      // Two paper bands in a row get a line between them.
      className={cn(TONES[tone], tone === "paper" && "border-line [.bg-surface+&]:border-t")}
    >
      <div
        className={cn(
          container,
          "py-12 sm:py-28",
          split && "grid gap-x-16 gap-y-6 sm:gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"
        )}
      >
        <div className={split ? "lg:sticky lg:top-28 lg:self-start" : "mb-6 sm:mb-14"}>
          <h2 id={`${id}-title`} className="reveal type-display max-w-4xl text-4xl text-ink sm:text-7xl">
            {title}
          </h2>
          {intro ? <p className="reveal mt-3 max-w-xl leading-relaxed sm:mt-5 sm:text-lg text-ink-muted">{intro}</p> : null}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

/** The ink band every standalone public page opens with. */
export function PageBand({
  title,
  intro,
  action,
  children,
}: {
  title: string;
  intro: ReactNode;
  action?: ReactNode;
  /** Sits beside the title on wide screens, e.g. the converter. */
  children?: ReactNode;
}) {
  return (
    <header className="on-ink">
      <div
        className={cn(
          container,
          "pt-7 pb-9 sm:pt-16 sm:pb-20",
          children && "grid items-center gap-6 sm:gap-10 lg:grid-cols-2 lg:gap-16"
        )}
      >
        <div>
          <h1 className="unveil type-display max-w-4xl text-[2.625rem] text-ink sm:text-8xl">{title}</h1>
          <p className="mt-3 max-w-xl leading-relaxed sm:mt-6 sm:text-lg text-ink-muted">{intro}</p>
          {action ? <div className="mt-5 sm:mt-8">{action}</div> : null}
        </div>
        {children}
      </div>
    </header>
  );
}
