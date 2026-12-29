"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu as MenuIcon, X } from "lucide-react";
import Logo from "@/components/layout/Logo";
import { useLogout } from "@/components/layout/useLogout";
import { ButtonLink, IconButton } from "@/components/ui/Button";

const linkClass =
  "relative inline-flex min-h-10 items-center rounded-lg px-3 text-[15px] font-medium text-ink-muted transition-colors after:absolute after:inset-x-3 after:bottom-1 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-ember hover:text-ink hover:after:scale-x-100 aria-[current=page]:text-ink aria-[current=page]:after:scale-x-100 motion-safe:after:transition-transform motion-safe:after:duration-250";

export default function Navbar({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  const links = [
    { label: "All conversions", href: "/tools" },
    { label: "Your files", href: "/file-handling" },
    { label: "API", href: "/docs" },
  ];

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      headerRef.current?.querySelector<HTMLElement>("[aria-expanded]")?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Logo />

        <nav aria-label="Main" className="hidden flex-1 items-center md:flex">
          {links.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              aria-current={pathname === l.href ? "page" : undefined}
              className={linkClass}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-1.5 md:flex">
          {signedIn ? (
            <ButtonLink href="/dashboard" size="sm">
              Go to dashboard
            </ButtonLink>
          ) : (
            <>
              <Link href="/login" className={linkClass}>
                Log in
              </Link>
              <ButtonLink href="/signup" size="sm" variant="secondary">
                Create account
              </ButtonLink>
            </>
          )}
        </div>

        <IconButton
          label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((v) => !v)}
          className="-mr-2 ml-auto h-11 w-11 text-ink md:hidden"
        >
          {open ? <X className="h-6 w-6" aria-hidden="true" /> : <MenuIcon className="h-6 w-6" aria-hidden="true" />}
        </IconButton>
      </div>

      {open ? (
        <nav
          id="mobile-menu"
          aria-label="Main"
          className="pop-in absolute inset-x-0 top-full border-b border-line bg-surface px-4 pb-5 md:hidden"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          {links.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              className="flex min-h-12 items-center border-b border-line text-base font-medium text-ink"
            >
              {l.label}
            </Link>
          ))}
          <div className="mt-5 grid grid-cols-2 gap-2">
            {signedIn ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    void logout();
                  }}
                  className="min-h-11 rounded-lg border border-line-strong bg-surface-elevated font-semibold text-ink"
                >
                  Log out
                </button>
                <ButtonLink href="/dashboard">Go to dashboard</ButtonLink>
              </>
            ) : (
              <>
                <ButtonLink href="/login" variant="secondary">
                  Log in
                </ButtonLink>
                <ButtonLink href="/signup">Create account</ButtonLink>
              </>
            )}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
