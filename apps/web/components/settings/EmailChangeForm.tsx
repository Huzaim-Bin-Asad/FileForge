"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Input, { PasswordInput } from "@/components/ui/Input";
import Alert from "@/components/ui/Alert";
import { messageOf, sendJson } from "@/lib/apiError";
import { toast } from "@/lib/toast";

/**
 * New email -> proof it's you -> code emailed to the new address. The proof is
 * the password, or for an account without one, a code sent to the current email.
 *
 * The new-email and password fields are deliberately on separate steps: a
 * form holding an email field followed by a password field is exactly what
 * browsers' password managers detect as a login form, so they autofilled
 * the saved sign-in email into "New email" and the password alongside it
 * on page load. The password step instead carries a hidden username field
 * with the *current* email, the pattern password managers use to match a
 * re-authentication prompt to the right saved credential.
 */
export default function EmailChangeForm({
  hasPassword,
  currentEmail,
}: {
  hasPassword: boolean;
  currentEmail: string;
}) {
  const router = useRouter();
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ownCode, setOwnCode] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "identity" | "confirm">("email");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleEmailStep(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!hasPassword) {
      setLoading(true);
      try {
        await sendJson("/api/account/confirm-code", "POST");
      } catch (err) {
        setError(messageOf(err));
        return;
      } finally {
        setLoading(false);
      }
    }
    setStep("identity");
  }

  async function handleRequest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/account/email/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newEmail, ...(hasPassword ? { password } : { confirmationCode: ownCode }) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Check your connection and try again.");
        return;
      }
      setStep("confirm");
      toast.success(`Code sent to ${newEmail}`);
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/account/email/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Check your connection and try again.");
        return;
      }
      toast.success("Email updated");
      setStep("email");
      setNewEmail("");
      setPassword("");
      setOwnCode("");
      setCode("");
      router.refresh();
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (step === "confirm") {
    return (
      <form onSubmit={handleConfirm} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <p className="text-sm text-ink-muted">
          Enter the code we sent to <span className="font-medium text-ink">{newEmail}</span>.
        </p>
        <Input
          label="Verification code"
          autoComplete="one-time-code"
          inputMode="numeric"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
        <div className="flex gap-3">
          <Button type="submit" loading={loading}>
            Confirm
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setStep("email");
              setPassword("");
              setOwnCode("");
              setCode("");
              setError(null);
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  if (step === "identity") {
    return (
      <form onSubmit={handleRequest} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <p className="text-sm text-ink-muted">
          Confirm it&apos;s you to change your email to{" "}
          <span className="font-medium text-ink">{newEmail}</span>.
          {hasPassword ? null : ` Enter the code we sent to ${currentEmail}.`}
        </p>
        <input
          type="text"
          name="username"
          autoComplete="username"
          value={currentEmail}
          readOnly
          hidden
        />
        {hasPassword ? (
          <PasswordInput
            label="Current password"
            name="current-password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            required
          />
        ) : (
          <Input
            key="own-code"
            label="Code from your current email"
            autoComplete="one-time-code"
            inputMode="numeric"
            value={ownCode}
            onChange={(e) => setOwnCode(e.target.value)}
            autoFocus
            required
          />
        )}
        <div className="flex gap-3">
          <Button type="submit" loading={loading}>
            Send code to new email
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setStep("email");
              setPassword("");
              setOwnCode("");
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

  return (
    <form onSubmit={handleEmailStep} className="space-y-4">
      {error && <Alert>{error}</Alert>}
      <Input
        label="New email"
        type="email"
        name="new-email"
        autoComplete="off"
        value={newEmail}
        onChange={(e) => setNewEmail(e.target.value)}
        required
      />
      <Button type="submit" loading={loading}>
        Continue
      </Button>
    </form>
  );
}
