"use client";

import { useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  FolderOpen,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  type LucideIcon,
} from "lucide-react";
import Logo from "@/components/layout/Logo";
import { useLogout } from "@/components/layout/useLogout";
import { ButtonLink, IconButton } from "@/components/ui/Button";
import Menu, { type MenuItem } from "@/components/ui/Menu";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  Icon: LucideIcon;
  prefetch?: false;
}

// No prefetch on Convert: /convert mints a new session id per request (see
// app/(app)/convert/page.tsx), and a cached redirect would reuse one.
const CONVERT: NavItem = { href: "/convert", label: "Convert", Icon: ArrowLeftRight, prefetch: false };
const DASHBOARD: NavItem = { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard };
const HISTORY: NavItem = { href: "/history", label: "History", Icon: History };
const COLLECTIONS: NavItem = { href: "/collections", label: "Collections", Icon: FolderOpen };
const TEMPLATES: NavItem = { href: "/templates", label: "Templates", Icon: Palette };
const API_KEYS: NavItem = { href: "/api-keys", label: "API keys", Icon: KeyRound };
const SETTINGS: NavItem = { href: "/profile", label: "Settings", Icon: Settings };

const SIDEBAR = [DASHBOARD, HISTORY, COLLECTIONS, TEMPLATES, API_KEYS, SETTINGS];
/** Five is what fits a phone's width; Templates and API keys move to the account menu. */
const TAB_BAR = [DASHBOARD, HISTORY, CONVERT, COLLECTIONS, SETTINGS];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Pulses while its link loads. This stands in for loading.tsx files, which
 * must not come back to pages that call router.refresh(): on Next 16.2 a
 * refresh there is sometimes dropped, leaving deleted or edited rows on screen.
 */
function NavIcon({ Icon, className }: { Icon: LucideIcon; className: string }) {
  const { pending } = useLinkStatus();
  return <Icon className={cn(className, pending && "animate-pulse")} aria-hidden="true" />;
}

function Avatar({ email }: { email: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-surface-elevated"
    >
      {email[0]?.toUpperCase()}
    </span>
  );
}

function AccountMenu({ email, extra = [], showEmail, ...menu }: {
  email: string;
  extra?: MenuItem[];
  showEmail?: boolean;
  side?: "top" | "bottom";
  align?: "left" | "right";
}) {
  const logout = useLogout();
  return (
    <Menu
      {...menu}
      label={`Account: ${email}`}
      trigger={
        <>
          <Avatar email={email} />
          {showEmail ? <span className="min-w-0 truncate text-sm">{email}</span> : null}
        </>
      }
      triggerClassName={cn(
        "flex min-h-11 items-center gap-2.5 rounded-lg px-1.5 text-left text-ink transition-colors hover:bg-hover",
        showEmail && "w-full"
      )}
      header={<p className="truncate border-b border-line px-3 pt-1.5 pb-2.5 text-sm text-ink-muted">{email}</p>}
      items={[
        ...extra,
        { label: "API docs", href: "/docs" },
        { label: "Log out", Icon: LogOut, onSelect: () => void logout(), danger: true },
      ]}
    />
  );
}

/** Desktop: left rail, collapsible to icons. */
export function WorkspaceSidebar({ email }: { email: string }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const activeIndex = SIDEBAR.findIndex((item) => isActive(pathname, item.href));
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface-elevated p-3 lg:flex",
        collapsed ? "w-17 items-center" : "w-64"
      )}
    >
      <div className={cn("flex items-center", collapsed ? "flex-col gap-2" : "justify-between pl-1.5")}>
        <Logo href="/dashboard" markOnly={collapsed} />
        <IconButton
          label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((v) => !v)}
        >
          <Toggle className="h-4.5 w-4.5" aria-hidden="true" />
        </IconButton>
      </div>

      <ButtonLink
        href="/convert"
        prefetch={false}
        aria-label={collapsed ? "New conversion" : undefined}
        title={collapsed ? "New conversion" : undefined}
        className={cn("mt-5", collapsed && "w-11 px-0")}
      >
        <ArrowLeftRight className="h-4.5 w-4.5" aria-hidden="true" />
        {collapsed ? null : "New conversion"}
      </ButtonLink>

      <nav aria-label="Workspace" className="mt-5 flex-1 overflow-y-auto">
        <div className="relative">
          {/* Rows are 2.75rem with a 0.25rem gap, so the highlight glides 3rem per step. */}
          <span
            aria-hidden="true"
            style={{ transform: `translateY(${Math.max(0, activeIndex) * 3}rem)` }}
            className={cn(
              "absolute inset-x-0 top-0 h-11 rounded-lg bg-ink ease-out-soft motion-safe:transition-[transform,opacity] motion-safe:duration-300",
              activeIndex < 0 && "opacity-0"
            )}
          />
          <ul className="space-y-1">
            {SIDEBAR.map(({ href, label, Icon }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    aria-label={collapsed ? label : undefined}
                    title={collapsed ? label : undefined}
                    className={cn(
                      "relative flex h-11 items-center gap-3 rounded-lg text-[15px] transition-colors",
                      collapsed ? "w-11 justify-center" : "px-3",
                      active ? "font-semibold text-surface-elevated" : "font-medium text-ink-muted hover:bg-hover hover:text-ink"
                    )}
                  >
                    <NavIcon Icon={Icon} className={"h-5 w-5 shrink-0"} />
                    {collapsed ? null : label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      <AccountMenu email={email} side="top" align="left" showEmail={!collapsed} />
    </aside>
  );
}

/** Phones and tablets: logo and account on top. */
export function WorkspaceTopbar({ email }: { email: string }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface-elevated px-4 lg:hidden">
      <Logo href="/dashboard" />
      <AccountMenu email={email} extra={[TEMPLATES, API_KEYS].map(({ label, href, Icon }) => ({ label, href, Icon }))} />
    </header>
  );
}

/** Phones and tablets: main sections along the bottom edge. */
export function WorkspaceTabBar() {
  const pathname = usePathname();
  const activeIndex = TAB_BAR.findIndex((item) => isActive(pathname, item.href));
  return (
    <nav
      aria-label="Workspace"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-elevated pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="relative mx-auto max-w-xl">
        <span
          aria-hidden="true"
          style={{ transform: `translateX(${Math.max(0, activeIndex) * 100}%)` }}
          className={cn(
            "absolute top-0 left-0 h-0.5 w-1/5 bg-ember ease-out-soft motion-safe:transition-[transform,opacity] motion-safe:duration-300",
            activeIndex < 0 && "opacity-0"
          )}
        />
        <ul className="grid grid-cols-5">
          {TAB_BAR.map(({ href, label, Icon, prefetch }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href} className="min-w-0">
                <Link
                  href={href}
                  prefetch={prefetch}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium focus-visible:-outline-offset-2",
                    active ? "text-ember-deep" : "text-ink-muted"
                  )}
                >
                  <NavIcon Icon={Icon} className="h-5.5 w-5.5" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
