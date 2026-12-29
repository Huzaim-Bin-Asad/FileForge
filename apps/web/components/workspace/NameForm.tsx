"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { messageOf } from "@/lib/apiError";

/** The one-field form inside "new" and "rename" dialogs. */
export default function NameForm({
  label,
  hint,
  initialValue = "",
  submitLabel,
  onSubmit,
}: {
  label: string;
  hint?: string;
  initialValue?: string;
  submitLabel: string;
  /** Rejects with a displayable message to keep the form open. */
  onSubmit: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initialValue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await onSubmit(name.trim());
        } catch (err) {
          setError(messageOf(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Input
        label={label}
        hint={hint}
        error={error}
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
        autoComplete="off"
        autoFocus
        required
      />
      <div className="mt-6 flex justify-end">
        <Button type="submit" loading={busy} disabled={!name.trim()}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
