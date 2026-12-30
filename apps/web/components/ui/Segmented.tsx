"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

/** A row of mutually exclusive options. Native radios, so arrow keys work for free. */
export default function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  const name = useId();
  const index = options.findIndex((o) => o.value === value);
  return (
    <fieldset className={cn("relative grid min-w-0 auto-cols-fr grid-flow-col rounded-lg border border-line-strong bg-surface-elevated p-0.5", className)}>
      <legend className="sr-only">{label}</legend>
      {index >= 0 ? (
        <span
          aria-hidden="true"
          style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
          className="absolute inset-y-0.5 left-0.5 rounded-md bg-ink ease-out-soft motion-safe:transition-transform motion-safe:duration-300"
        />
      ) : null}
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            "relative grid min-h-9 place-items-center rounded-md px-3 text-center text-sm font-medium whitespace-nowrap transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ember-deep",
            o.value === value ? "text-surface-elevated" : "text-ink-muted hover:text-ink"
          )}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
            className="sr-only"
          />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}
