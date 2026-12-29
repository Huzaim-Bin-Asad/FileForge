import type { Metadata } from "next";
import Logo from "@/components/layout/Logo";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Page not found | FileForge" };

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center px-4 py-16 sm:px-6">
      <Logo />
      <h1 className="type-wide mt-10 text-4xl font-bold text-ink">This page doesn’t exist</h1>
      <p className="mt-3 text-lg text-ink-muted">
        The link may be old, or the address may have a typo in it.
      </p>
      <div className="mt-8 flex flex-wrap gap-2">
        <ButtonLink href="/">Convert a file</ButtonLink>
        <ButtonLink href="/tools" variant="secondary">
          See all conversions
        </ButtonLink>
      </div>
    </main>
  );
}
