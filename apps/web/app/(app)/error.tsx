"use client";

import { useEffect } from "react";
import Button, { ButtonLink } from "@/components/ui/Button";

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-xl flex-col items-start py-10 sm:py-16">
      <h1 className="type-display text-4xl sm:text-5xl text-ink">This page didn’t load</h1>
      <p className="mt-3 text-lg text-ink-muted">
        Something went wrong on our side. Your files are not affected.
      </p>
      {error.digest ? <p className="mt-2 text-sm text-ink-muted">Error reference: {error.digest}</p> : null}
      <div className="mt-8 flex flex-wrap gap-2">
        <Button onClick={() => unstable_retry()}>Try again</Button>
        <ButtonLink href="/dashboard" variant="secondary">
          Go to dashboard
        </ButtonLink>
      </div>
    </div>
  );
}
