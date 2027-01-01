"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Button from "@/components/ui/Button";
import Input, { PasswordInput } from "@/components/ui/Input";
import Alert from "@/components/ui/Alert";
import GoogleButton from "@/components/auth/GoogleButton";

export default function SignupForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [signupId, setSignupId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [resent, setResent] = useState(false);

  /** Also how a new code is sent: each one belongs to its own signup. */
  async function requestCode() {
    setError(null);
    setResent(false);
    setLoading(true);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Something went wrong. Check your connection and try again.");
        return;
      }
      setResent(signupId !== null);
      setSignupId(data.signupId);
      setCode("");
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResent(false);
    setLoading(true);
    try {
      const response = await fetch("/api/auth/signup/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signupId, code }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Something went wrong. Check your connection and try again.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (signupId) {
    return (
      <form onSubmit={handleVerify} className="space-y-5">
        {error && <Alert>{error}</Alert>}
        {resent && <Alert variant="success">We sent a new code. Older ones no longer work.</Alert>}
        <p className="leading-relaxed text-ink-muted">
          We emailed a 6-digit code to{" "}
          <span className="font-medium wrap-anywhere text-ink">{email}</span>. Enter it to finish
          creating your account.
        </p>
        <Input
          label="Code from the email"
          autoComplete="one-time-code"
          inputMode="numeric"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          hint="It expires in 15 minutes. If you can't find it, check your spam folder."
          autoFocus
          required
        />
        <Button type="submit" loading={loading} className="w-full">
          Create account
        </Button>
        <div className="flex flex-wrap justify-center gap-x-2">
          <Button variant="ghost" size="sm" disabled={loading} onClick={requestCode}>
            Send a new code
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={() => {
              setSignupId(null);
              setCode("");
              setError(null);
              setResent(false);
            }}
          >
            Use a different email
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <GoogleButton next="/dashboard" label="Sign up with Google" />

      <div className="flex items-center gap-3 text-sm text-ink-muted">
        <div className="h-px flex-1 bg-line" />
        or with email
        <div className="h-px flex-1 bg-line" />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          requestCode();
        }}
        className="space-y-5"
      >
        {error && <Alert>{error}</Alert>}
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <PasswordInput
          label="Password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="At least 8 characters."
          minLength={8}
          required
        />
        <Button type="submit" loading={loading} className="w-full">
          Continue
        </Button>
        <p className="text-center text-sm text-ink-muted">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-ember-deep underline underline-offset-3 hover:text-ink">
            Log in
          </Link>
        </p>
      </form>
    </div>
  );
}
