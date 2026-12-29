"use client";

import { useId } from "react";
import { FormatTag } from "@/components/convert/FormatIcon";
import type { ConversionTarget } from "@/lib/converters/catalog";
import { cn } from "@/lib/utils";

export default function TargetPicker({
  targets,
  value,
  onChange,
  disabled,
}: {
  targets: ConversionTarget[];
  value: ConversionTarget | null;
  onChange: (target: ConversionTarget) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2.5 text-sm font-medium text-ink">Convert to</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]">
        {targets.map((t, i) => {
          const active = value?.type === t.type;
          return (
            <label
              key={t.type}
              style={{ animationDelay: `${i * 30}ms` }}
              className={cn(
                "row-in flex min-h-12 min-w-0 items-center gap-2.5 rounded-lg border px-3 text-[15px] font-medium text-ink transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ember",
                active
                  ? "border-ember bg-ember-soft ring-1 ring-ember"
                  : "border-line-strong bg-surface-elevated hover:bg-hover"
              )}
            >
              <input
                type="radio"
                name={name}
                value={t.type}
                checked={active}
                onChange={() => onChange(t)}
                className="sr-only"
              />
              <FormatTag
                ext={t.targetExt}
                className={cn("ease-spring motion-safe:transition-transform motion-safe:duration-250", active && "scale-110")}
              />
              <span className="truncate">{t.targetLabel === "TXT" ? "Text" : t.targetLabel}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
