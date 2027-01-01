import type { ReactNode } from "react";
import { PageBand, container } from "@/components/site/Section";
import { cn } from "@/lib/utils";

export const policyLink = "font-medium text-ember-deep underline underline-offset-3";

/** A page of plain statements: each <section> is a heading on the left and its text on the right. */
export default function PolicyPage({
  title,
  intro,
  art,
  children,
}: {
  title: string;
  intro: ReactNode;
  /** Sits beside the title on wide screens. */
  art?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article>
      <PageBand title={title} intro={intro}>
        {art}
      </PageBand>
      <div
        className={cn(
          container,
          "py-2 leading-relaxed text-ink-muted sm:py-10 sm:text-lg [&_h2]:mb-2.5 sm:[&_h2]:mb-4 [&_h2]:type-display [&_h2]:text-2xl sm:[&_h2]:text-3xl [&_h2]:text-ink [&>section]:border-b [&>section]:border-line-strong [&>section]:py-6 sm:[&>section]:py-10 [&>section:last-child]:border-0 lg:[&>section]:grid lg:[&>section]:grid-cols-[1fr_2fr] lg:[&>section]:gap-x-16 lg:[&>section>:not(h2)]:col-start-2 [&_li+li]:mt-2 [&_p]:max-w-2xl [&_ul]:max-w-2xl [&_ul]:list-disc [&_ul]:pl-5"
        )}
      >
        {children}
      </div>
    </article>
  );
}
