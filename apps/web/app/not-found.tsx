import type { Metadata } from "next";
import Logo from "@/components/layout/Logo";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Page not found | FileForge" };

export default function NotFound() {
  return (
    <main className="on-ink flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-start justify-center px-4 py-16 sm:px-8">
      <Logo />
      <h1 className="unveil type-display mt-8 max-w-3xl text-[2.625rem] sm:mt-12 sm:text-8xl text-ink">This page doesn’t exist</h1>
      <p className="mt-5 text-lg text-ink-muted">
        The link may be old, or the address may have a typo in it.
      </p>
      <div className="mt-8 flex flex-wrap gap-2">
        <ButtonLink href="/">Convert a file</ButtonLink>
        <ButtonLink href="/tools" variant="secondary">
          See all conversions
        </ButtonLink>
      </div>
      </div>
    </main>
  );
}
