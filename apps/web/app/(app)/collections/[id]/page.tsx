import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { collections } from "@/lib/db/schema";
import { listConversions, type ListSearchParams } from "@/lib/conversionList";
import { getSessionUser } from "@/lib/auth/session";
import { isSessionId as isUuid } from "@/lib/convertSessions";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Card";
import HistoryList from "@/components/workspace/HistoryList";
import WorkspaceShell from "@/components/workspace/WorkspaceShell";

export const metadata = {
  title: "Collection | FileForge",
};

type Props = { params: Promise<{ id: string }>; searchParams: Promise<ListSearchParams> };

export default async function CollectionDetailPage({ params, searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/collections");
  }
  const { id } = await params;
  // Postgres rejects a non-uuid outright, which would be a 500 rather than a 404.
  if (!isUuid(id)) notFound();

  const [collection] = await db
    .select()
    .from(collections)
    .where(and(eq(collections.id, id), eq(collections.userId, user.id)))
    .limit(1);

  if (!collection) {
    notFound();
  }

  const { formats, ...list } = await listConversions(user.id, await searchParams, id);

  return (
    <WorkspaceShell
      title={collection.name}
      action={
        <ButtonLink href="/collections" variant="secondary">
          All collections
        </ButtonLink>
      }
    >
      {formats.length === 0 ? (
        <EmptyState
          title="Nothing in here yet"
          action={<ButtonLink href="/history">Go to history</ButtonLink>}
        >
          Open the menu next to a file in your history and choose “Move to collection”.
        </EmptyState>
      ) : (
        <HistoryList {...list} formats={formats} />
      )}
    </WorkspaceShell>
  );
}
