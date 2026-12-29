"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Input, { PasswordInput } from "@/components/ui/Input";
import Alert from "@/components/ui/Alert";
import { messageOf, sendJson } from "@/lib/apiError";

/** A first password for a Google-only account, confirmed by a code sent to its email. */
export default function SetPasswordForm({ email }: { email: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"start" | "form" | "done">("start");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function run(action: () => Promise<void>) {
    setError(null);
    setLoading(true);
    try {
      await action();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setLoading(false);
    }
  }

  function sendCode() {
    return run(async () => {
      await sendJson("/api/account/confirm-code", "POST");
      setStep("form");
    });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    return run(async () => {
      await sendJson("/api/account/password", "POST", { newPassword, confirmationCode: code });
      setStep("done");
      router.refresh();
    });
  }

  if (step === "done") {
    return (
      <Alert variant="success">
        Password set. You can now sign in with your email and password.
      </Alert>
    );
  }

  if (step === "start") {
    return (
      <div className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <p className="text-sm text-ink-muted">
          To confirm it’s you, we’ll send a code to{" "}
          <span className="font-medium break-all text-ink">{email}</span>.
        </p>
        <Button onClick={sendCode} loading={loading}>
          Send code
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && <Alert>{error}</Alert>}
      <Input
        label="Code from your email"
        autoComplete="one-time-code"
        inputMode="numeric"
        hint={`Sent to ${email}. It works for 15 minutes.`}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        autoFocus
        required
      />
      <PasswordInput
        label="New password"
        autoComplete="new-password"
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        minLength={8}
        required
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={loading}>
          Set password
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setStep("start");
            setCode("");
            setError(null);
          }}
        >
          Back
        </Button>
      </div>
    </form>
  );
}
