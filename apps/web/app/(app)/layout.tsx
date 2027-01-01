import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import type { AppearanceColors } from "@/lib/appearance";
import { WorkspaceSidebar, WorkspaceTabBar, WorkspaceTopbar } from "@/components/workspace/WorkspaceNav";
import Toaster from "@/components/ui/Toaster";
import AppearanceProvider from "@/components/appearance/AppearanceProvider";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();

  // The lightweight session check above only decodes the access-token
  // cookie. It doesn't carry the theme columns, and its email can be up to 15
  // minutes behind a change, so both come from a small query.
  let colors: AppearanceColors | null = null;
  let email = user?.email ?? "";
  if (user) {
    const [row] = await db
      .select({
        email: users.email,
        themeBackground: users.themeBackground,
        themeAccent: users.themeAccent,
        themeText: users.themeText,
      })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);
    if (row) email = row.email;
    if (row?.themeBackground && row.themeAccent && row.themeText) {
      colors = { background: row.themeBackground, accent: row.themeAccent, text: row.themeText };
    }
  }

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-surface lg:flex-row">
      {user ? (
        <>
          <AppearanceProvider colors={colors} />
          <a
            href="#main"
            className="sr-only z-50 rounded-lg bg-ink px-4 py-2 text-surface-elevated focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          >
            Skip to content
          </a>
          <WorkspaceSidebar email={email} />
          <WorkspaceTopbar email={email} />
        </>
      ) : null}
      {/* Bottom padding on small screens clears the fixed tab bar. */}
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 pb-20 outline-none lg:pb-0">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-8 sm:py-10">{children}</div>
      </main>
      {user ? <WorkspaceTabBar /> : null}
      <Toaster />
    </div>
  );
}
