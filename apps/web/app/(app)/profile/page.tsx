import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import {
  getCurrentBillingPeriodUsage,
  groupUsageIntoSessions,
  listRecentUsageEvents,
  type UsageSession,
} from "@/lib/usage";
import { formatBytes, formatDurationMs, relativeTime } from "@/lib/dashboard/stats";
import type { AppearanceColors } from "@/lib/appearance";
import Card, { EmptyState } from "@/components/ui/Card";
import TextLink from "@/components/ui/TextLink";
import StatRow from "@/components/dashboard/StatRow";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";
import SetPasswordForm from "@/components/auth/SetPasswordForm";
import DeleteAccountForm from "@/components/auth/DeleteAccountForm";
import DeactivateAccountForm from "@/components/settings/DeactivateAccountForm";
import ProfileForm from "@/components/settings/ProfileForm";
import AvatarUpload from "@/components/settings/AvatarUpload";
import EmailChangeForm from "@/components/settings/EmailChangeForm";
import TwoFactorSettings from "@/components/settings/TwoFactorSettings";
import AppearanceSettings from "@/components/settings/AppearanceSettings";
import UpgradeButton from "@/components/settings/UpgradeButton";
import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Settings | FileForge",
};

const TABS = [
  { key: "profile", label: "Profile" },
  { key: "security", label: "Security" },
  { key: "billing", label: "Usage and plan" },
  { key: "appearance", label: "Appearance" },
  { key: "danger", label: "Close account" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    redirect("/login?next=/profile");
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, sessionUser.id))
    .limit(1);

  if (!user) {
    redirect("/login?next=/profile");
  }

  const { tab: rawTab } = await searchParams;
  const tab: TabKey = TABS.some((t) => t.key === rawTab) ? (rawTab as TabKey) : "profile";

  const hasPassword = Boolean(user.passwordHash);
  const twoFactorEnabled = Boolean(user.totpEnabledAt);
  const displayName = user.name?.trim() || user.email.split("@")[0]!;
  const appearanceColors: AppearanceColors | null =
    user.themeBackground && user.themeAccent && user.themeText
      ? { background: user.themeBackground, accent: user.themeAccent, text: user.themeText }
      : null;

  return (
    <WorkspaceShell title="Settings" subtitle={user.email}>
      <nav
        aria-label="Settings sections"
        className="-mx-4 flex gap-5 overflow-x-auto border-b border-line px-4 scrollbar-none sm:mx-0 sm:px-0"
      >
        {TABS.map((t) => {
          const active = t.key === tab;
          return (
            <Link
              key={t.key}
              href={t.key === "profile" ? "/profile" : `/profile?tab=${t.key}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 shrink-0 items-center border-b-2 text-[15px] font-medium transition-colors focus-visible:-outline-offset-2",
                active
                  ? "border-ember text-ink"
                  : "border-transparent text-ink-muted hover:text-ink"
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-6 flex flex-col gap-4">
        {tab === "profile" && (
          <>
            <Card>
              <h2 className="mb-1 text-lg font-semibold text-ink">Profile</h2>
              <p className="mb-5 text-[15px] text-ink-muted">
                Only you can see your name and photo.
              </p>
              <div className="mb-6">
                <AvatarUpload hasAvatar={Boolean(user.avatarBlobPath)} displayName={displayName} />
              </div>
              <ProfileForm initialName={user.name ?? ""} />
            </Card>

            <Card>
              <h2 className="mb-1 text-lg font-semibold text-ink">Email</h2>
              <p className="mb-5 text-[15px] text-ink-muted">
                Currently <span className="font-medium break-all text-ink">{user.email}</span>.
                We’ll send a code to the new address before switching.
              </p>
              <EmailChangeForm hasPassword={hasPassword} currentEmail={user.email} />
            </Card>
          </>
        )}

        {tab === "security" && (
          <>
            <Card>
              {hasPassword ? (
                <>
                  <h2 className="mb-1 text-lg font-semibold text-ink">
                    Change password
                  </h2>
                  <p className="mb-5 text-[15px] text-ink-muted">
                    Updating your password signs you out everywhere.
                  </p>
                  <ChangePasswordForm />
                </>
              ) : (
                <>
                  <h2 className="mb-1 text-lg font-semibold text-ink">
                    Create a password
                  </h2>
                  <p className="mb-5 text-[15px] text-ink-muted">
                    You log in with Google. Add a password to log in with your email address
                    too. Google keeps working.
                  </p>
                  <SetPasswordForm email={user.email} />
                </>
              )}
            </Card>

            <Card>
              <h2 className="mb-1 text-lg font-semibold text-ink">
                Two-factor authentication
              </h2>
              <p className="mb-5 text-[15px] text-ink-muted">
                Require a code from an authenticator app, in addition to your
                password or Google sign-in.
              </p>
              <TwoFactorSettings
                enabled={twoFactorEnabled}
                hasPassword={hasPassword}
                email={user.email}
              />
            </Card>
          </>
        )}

        {tab === "billing" && <UsageBillingTab userId={user.id} />}

        {tab === "appearance" && (
          <Card>
            <h2 className="mb-1 text-lg font-semibold text-ink">Appearance</h2>
            <p className="mb-5 text-[15px] text-ink-muted">
              Pick a preset or build your own. Light/Dark is saved on this
              browser; a custom palette is saved to your account.
            </p>
            <AppearanceSettings initialColors={appearanceColors} />
          </Card>
        )}

        {tab === "danger" && (
          <>
            <Card>
              <h2 className="mb-1 text-lg font-semibold text-ink">
                Deactivate account
              </h2>
              <p className="mb-5 text-[15px] text-ink-muted">
                Take a break without losing anything. Signs you out everywhere and
                pauses your API keys until you sign in again.
              </p>
              <DeactivateAccountForm hasPassword={hasPassword} />
            </Card>

            <Card className="border-danger">
              <h2 className="mb-1 text-lg font-semibold text-ink">
                Delete account
              </h2>
              <p className="mb-5 text-[15px] text-ink-muted">
                Permanently delete your account and conversion history.
              </p>
              <DeleteAccountForm hasPassword={hasPassword} />
            </Card>
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}

const ACTIVITY_EVENT_LIMIT = 300;
const ACTIVITY_SESSION_LIMIT = 15;

const TIME_FORMAT: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };

/** "Sep 28, 11:09 AM", or "Sep 23, 11:05 – 11:23 PM" when the session spans time. */
function formatSessionRange({ start, end }: UsageSession): string {
  const day = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const time = (d: Date) => d.toLocaleTimeString("en-US", TIME_FORMAT);
  if (end.getTime() - start.getTime() < 60_000) return `${day(end)}, ${time(end)}`;
  if (day(start) !== day(end)) return `${day(start)}, ${time(start)} – ${day(end)}, ${time(end)}`;
  // Same day: drop the start's AM/PM when both ends share it.
  const [startClock, startPeriod] = time(start).split(" ");
  const endLabel = time(end);
  const startLabel = endLabel.endsWith(startPeriod) ? startClock : time(start);
  return `${day(end)}, ${startLabel} – ${endLabel}`;
}

async function UsageBillingTab({ userId }: { userId: string }) {
  const [{ periodEnd, usage }, events] = await Promise.all([
    getCurrentBillingPeriodUsage(userId),
    listRecentUsageEvents(userId, ACTIVITY_EVENT_LIMIT),
  ]);
  const sessions = groupUsageIntoSessions(events, {
    truncated: events.length === ACTIVITY_EVENT_LIMIT,
  }).slice(0, ACTIVITY_SESSION_LIMIT);
  const showApiColumn = sessions.some((s) => s.totals.api_request > 0);

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h2 className="mb-3 text-lg font-semibold text-ink">Plan</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Card>
            <h3 className="font-semibold text-ink">Free</h3>
            <p className="mt-1 text-2xl font-bold text-ink">$0</p>
            <p className="mt-2 text-sm text-ink-muted">
              Your current plan. Usage counts restart on{" "}
              {periodEnd.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}.
            </p>
          </Card>
          {/*
            No billing processor exists yet — this is a deliberately
            placeholder card, built ahead of the real thing at the user's
            explicit request. It must never claim a purchase succeeded.
          */}
          <Card>
            <h3 className="font-semibold text-ink">Pro, coming later</h3>
            <p className="mt-1 text-2xl font-bold text-ink">
              $20 <span className="text-base font-normal text-ink-muted">a month</span>
            </p>
            <p className="mt-2 text-sm text-ink-muted">Higher limits and priority processing.</p>
            <UpgradeButton />
          </Card>
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">Usage this month</h2>
        </div>
        <Card className="p-0 sm:p-0">
          <StatRow
            stats={[
              { label: "Files converted", value: usage.file_processed.amount.toLocaleString("en-US") },
              { label: "API requests", value: usage.api_request.amount.toLocaleString("en-US") },
              { label: "Processing time", value: formatDurationMs(usage.processing_time.amount) },
              { label: "Data transferred", value: formatBytes(usage.bandwidth.amount) },
            ]}
          />
        </Card>
        <p className="mt-3 text-sm text-ink-muted">
          For trends and a breakdown by format, see the{" "}
          <TextLink href="/dashboard">dashboard</TextLink>
          .
        </p>
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold text-ink">Recent activity</h2>
        {sessions.length === 0 ? (
          <EmptyState title="No activity yet">
            Convert a file or call the API and it will show up here.
          </EmptyState>
        ) : (
          <div
            role="region"
            aria-label="Recent activity"
            tabIndex={0}
            className="overflow-x-auto rounded-xl border border-line bg-surface-elevated"
          >
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-sm text-ink-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Session</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Files</th>
                  {showApiColumn && (
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">API requests</th>
                  )}
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Bandwidth</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Processing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sessions.map((session) => (
                  <tr key={session.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-ink">
                      <span title={`${session.start.toISOString()} – ${session.end.toISOString()}`}>
                        {formatSessionRange(session)}
                      </span>
                      <span className="text-ink-muted"> · {relativeTime(session.end)}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink">
                      {session.totals.file_processed}
                    </td>
                    {showApiColumn && (
                      <td className="px-4 py-2.5 text-right tabular-nums text-ink">
                        {session.totals.api_request}
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink">
                      {formatBytes(session.totals.bandwidth)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink">
                      {formatDurationMs(session.totals.processing_time)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
