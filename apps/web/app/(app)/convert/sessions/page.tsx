import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { listSessions } from "@/lib/convertSessions";
import SessionList from "@/components/convert/SessionList";
import { ButtonLink } from "@/components/ui/Button";
import Card, { EmptyState } from "@/components/ui/Card";
import WorkspaceShell from "@/components/workspace/WorkspaceShell";

export const metadata = {
  title: "Sessions | FileForge",
};

export default async function ConvertSessionsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/convert/sessions");

  const sessions = await listSessions(user.id, { limit: 100 });

  return (
    <WorkspaceShell
      title="Sessions"
      subtitle="Each visit to Convert is a session. Open one to pick up where you left off."
      action={
        <ButtonLink href="/history" variant="secondary">
          View all files
        </ButtonLink>
      }
    >
      {sessions.length === 0 ? (
        <EmptyState
          title="No sessions yet"
          action={
            <ButtonLink href="/convert" prefetch={false}>
              Convert a file
            </ButtonLink>
          }
        >
          Convert a file and its session will be listed here.
        </EmptyState>
      ) : (
        <Card>
          <SessionList sessions={sessions} />
        </Card>
      )}
    </WorkspaceShell>
  );
}
