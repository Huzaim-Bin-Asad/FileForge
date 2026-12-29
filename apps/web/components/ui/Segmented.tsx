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
  return (
    <fieldset className={cn("flex min-w-0 rounded-lg border border-line-strong bg-surface-elevated p-0.5", className)}>
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            "grid min-h-9 flex-1 place-items-center rounded-md px-3 text-center text-sm font-medium whitespace-nowrap transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ember",
            o.value === value ? "bg-ink text-surface-elevated" : "text-ink-muted hover:text-ink"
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
