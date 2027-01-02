import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** A labeled checkbox in the app's own look. A real input underneath, so forms, keys and screen readers work as usual. */
export default function Checkbox({ label, hint, checked, onChange, className }: { label: ReactNode; hint?: string; checked: boolean; onChange: (checked: boolean) => void; className?: string }) {
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-[15px] leading-6 text-ink", className)}>
      <span className="relative mt-0.5 grid h-5 w-5 shrink-0 place-items-center">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer absolute inset-0 cursor-pointer appearance-none rounded-[5px] border border-line-strong bg-surface-elevated transition-colors checked:border-ember-deep checked:bg-ember-deep hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-deep"
        />
        <Check aria-hidden="true" strokeWidth={3.5} className="pointer-events-none relative h-3.5 w-3.5 scale-50 text-surface-elevated opacity-0 peer-checked:scale-100 peer-checked:opacity-100 motion-safe:transition-[scale,opacity] motion-safe:duration-150" />
      </span>
      <span>
        {label}
        {hint ? <span className="block text-sm text-ink-muted">{hint}</span> : null}
      </span>
    </label>
  );
}
