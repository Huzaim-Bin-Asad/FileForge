"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  hint?: ReactNode;
  /** A control drawn inside the field's right edge. */
  adornment?: ReactNode;
}

export default function Input({
  label,
  error,
  hint,
  adornment,
  id,
  className,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const noteId = `${inputId}-note`;
  const note = error ?? hint;

  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          className={cn(
            "min-h-11 w-full rounded-lg border bg-surface-elevated px-3.5 py-2 text-base sm:min-h-12 text-ink transition-colors placeholder:text-ink-muted",
            "focus:outline-2 focus:outline-offset-0 focus:outline-ember-deep",
            error ? "border-danger" : "border-line-strong",
            adornment && "pr-12",
            className
          )}
          {...props}
        />
        {adornment ? <div className="absolute inset-y-0 right-0.5 flex items-center">{adornment}</div> : null}
      </div>
      {note ? (
        <p
          id={noteId}
          role={error ? "alert" : undefined}
          className={cn("mt-1.5 text-sm", error ? "text-danger" : "text-ink-muted")}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}

export function PasswordInput(props: Omit<InputProps, "type" | "adornment">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      adornment={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="grid h-10 w-10 place-items-center rounded-md text-ink-muted hover:text-ink"
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </button>
      }
    />
  );
}
