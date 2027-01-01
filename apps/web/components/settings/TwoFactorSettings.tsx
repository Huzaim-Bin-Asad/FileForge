"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldOff } from "lucide-react";
import Button from "@/components/ui/Button";
import Input, { PasswordInput } from "@/components/ui/Input";
import Alert from "@/components/ui/Alert";
import { messageOf, sendJson } from "@/lib/apiError";
import { toast } from "@/lib/toast";

type Stage = "idle" | "identity" | "setup" | "codes" | "disable";

export default function TwoFactorSettings({
  enabled,
  hasPassword,
  email,
}: {
  enabled: boolean;
  hasPassword: boolean;
  email: string;
}) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("idle");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  /** The password, or the emailed code on an account without one. */
  const [proof, setProof] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function reset() {
    setStage("idle");
    setSecret("");
    setCode("");
    setProof("");
    setDisableCode("");
    setError(null);
  }

  async function askIdentity() {
    if (!hasPassword) {
      setLoading(true);
      try {
        await sendJson("/api/account/confirm-code", "POST");
      } catch (e) {
        toast.error(messageOf(e));
        return;
      } finally {
        setLoading(false);
      }
    }
    setStage("identity");
  }

  async function startSetup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await sendJson<{ secret: string }>(
        "/api/account/2fa/setup",
        "POST",
        hasPassword ? { password: proof } : { confirmationCode: proof }
      );
      setSecret(data.secret);
      setProof("");
      setStage("setup");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }

  async function confirmSetup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/account/2fa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Check your connection and try again.");
        return;
      }
      setBackupCodes(data.backupCodes);
      setStage("codes");
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDisable(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/account/2fa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: disableCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Check your connection and try again.");
        return;
      }
      toast.success("Two-factor authentication turned off");
      reset();
      router.refresh();
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  function finishCodes() {
    reset();
    toast.success("Two-factor authentication is on");
    router.refresh();
  }

  if (stage === "codes") {
    return (
      <div className="space-y-4">
        <Alert variant="success">
          Two-factor authentication is on. Save these backup codes somewhere
          safe — each works once, and they won&apos;t be shown again.
        </Alert>
        <div data-copyable className="grid grid-cols-2 gap-2 rounded-lg bg-hover p-4 font-mono text-sm text-ink sm:grid-cols-4">
          {backupCodes.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        <Button onClick={finishCodes}>Done</Button>
      </div>
    );
  }

  if (stage === "setup") {
    return (
      <form onSubmit={confirmSetup} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <p className="text-sm text-ink-muted">
          In your authenticator app (Google Authenticator, 1Password, Authy,
          etc.), add a new account and enter this code manually:
        </p>
        <p data-copyable className="rounded-lg bg-hover px-4 py-3 text-center font-mono text-lg tracking-widest break-all text-ink">
          {secret}
        </p>
        <Input
          label="6-digit code"
          autoComplete="one-time-code"
          inputMode="numeric"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
          required
        />
        <div className="flex gap-3">
          <Button type="submit" loading={loading}>
            Turn on
          </Button>
          <Button type="button" variant="secondary" onClick={reset}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  if (stage === "identity") {
    return (
      <form onSubmit={startSetup} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        {hasPassword ? (
          <PasswordInput
            label="Confirm your password"
            autoComplete="current-password"
            value={proof}
            onChange={(e) => setProof(e.target.value)}
            autoFocus
            required
          />
        ) : (
          <Input
            label="Code from your email"
            autoComplete="one-time-code"
            inputMode="numeric"
            hint={`Sent to ${email}. It works for 15 minutes.`}
            value={proof}
            onChange={(e) => setProof(e.target.value)}
            autoFocus
            required
          />
        )}
        <div className="flex gap-3">
          <Button type="submit" loading={loading}>
            Continue
          </Button>
          <Button type="button" variant="secondary" onClick={reset}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  if (stage === "disable") {
    return (
      <form onSubmit={handleDisable} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <Input
          label="Authentication or backup code"
          autoComplete="one-time-code"
          hint="From your authenticator app, or one of the backup codes you saved."
          value={disableCode}
          onChange={(e) => setDisableCode(e.target.value)}
          autoFocus
          required
        />
        <div className="flex gap-3">
          <Button type="submit" variant="danger" loading={loading}>
            Turn off
          </Button>
          <Button type="button" variant="secondary" onClick={reset}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        {enabled ? (
          <ShieldCheck className="h-5 w-5 shrink-0 text-success" />
        ) : (
          <ShieldOff className="h-5 w-5 shrink-0 text-ink-muted" />
        )}
        <div>
          <p className="text-sm font-medium text-ink">
            {enabled ? "Two-factor authentication is on" : "Two-factor authentication is off"}
          </p>
          <p className="text-xs text-ink-muted">
            {enabled
              ? "A code from your authenticator app is required at sign-in."
              : "Add a code from an authenticator app as a second step at sign-in."}
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant={enabled ? "secondary" : "primary"}
        onClick={() => (enabled ? setStage("disable") : askIdentity())}
        loading={loading}
      >
        {enabled ? "Turn off" : "Turn on"}
      </Button>
    </div>
  );
}
