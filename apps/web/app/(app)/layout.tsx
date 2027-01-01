import { getAccountTheme } from "@/lib/accountTheme";
import { getSessionUser } from "@/lib/auth/session";
import { WorkspaceSidebar, WorkspaceTabBar, WorkspaceTopbar } from "@/components/workspace/WorkspaceNav";
import Toaster from "@/components/ui/Toaster";
import AppearanceProvider from "@/components/appearance/AppearanceProvider";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();

  const theme = user ? await getAccountTheme(user.id) : null;
  const colors = theme?.colors ?? null;
  const email = theme?.email ?? user?.email ?? "";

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
