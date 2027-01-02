import { notFound, redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { collections, conversions } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import {
  getSessionAttempts,
  getSessionOwner,
  isSessionId,
  listSessions,
} from "@/lib/convertSessions";
import { listTemplatesOrNone } from "@/lib/templates";
import ConvertPanel, { type ServerAttempt } from "@/components/convert/ConvertPanel";
import SessionList from "@/components/convert/SessionList";
import Card, { CardHeader } from "@/components/ui/Card";
import TextLink from "@/components/ui/TextLink";
import ConversionRow from "@/components/workspace/ConversionRow";
import WorkspaceShell from "@/components/workspace/WorkspaceShell";

export const metadata = {
  title: "Convert | FileForge",
  description: "Convert PDF, Word, Excel, PowerPoint, Markdown, HTML and more.",
};

type Params = { params: Promise<{ sessionId: string }> };

export default async function ConvertSessionPage({ params }: Params) {
  const { sessionId } = await params;
  if (!isSessionId(sessionId)) notFound();

  const user = await getSessionUser();
  if (!user) redirect(`/login?next=/convert/${sessionId}`);

  // No row yet just means a new session nobody has converted in.
  const owner = await getSessionOwner(sessionId);
  if (owner && owner !== user.id) notFound();

  const [userCollections, recent, attempts, otherSessions, templates] = await Promise.all([
        db
          .select({ id: collections.id, name: collections.name })
          .from(collections)
          .where(eq(collections.userId, user.id))
          .orderBy(desc(collections.createdAt)),
        db
          .select({
            id: conversions.id,
            originalFilename: conversions.originalFilename,
            sourceFormat: conversions.sourceFormat,
            targetFormat: conversions.targetFormat,
            createdAt: conversions.createdAt,
            mimeType: conversions.mimeType,
          })
          .from(conversions)
          .where(eq(conversions.userId, user.id))
          .orderBy(desc(conversions.createdAt))
          .limit(5),
    owner ? getSessionAttempts(user.id, sessionId) : [],
    listSessions(user.id, { limit: 5, excludeId: sessionId }),
    listTemplatesOrNone(user.id),
  ]);

  const serverAttempts: ServerAttempt[] = attempts.map((a) => {
    const active = a.status === "queued" || a.status === "processing";
    return {
      jobId: a.jobId,
      filename: a.filename,
      targetLabel: a.targetLabel,
      status: a.stale || a.status === "failed" || a.status === "cancelled"
        ? "failed"
        : active
          ? "processing"
          : "completed",
      message: a.stale
        ? "Interrupted before it finished."
        : a.status === "cancelled"
          ? "Cancelled."
          : a.errorMessage,
      conversionId: a.conversionId,
      createdAt: a.createdAt.toISOString(),
    };
  });

  return (
    <WorkspaceShell title="Convert" subtitle="Check and edit the result before you download it. Downloads are saved to your history.">
      <div className="flex flex-col gap-5">
        <ConvertPanel
          key={sessionId}
          sessionId={sessionId}
          serverAttempts={serverAttempts}
          collections={userCollections}
          templates={templates}
        />

        {recent.length > 0 || otherSessions.length > 0 ? (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {recent.length > 0 ? (
              <Card>
                <CardHeader title="Recent files" action={<TextLink href="/history">View all</TextLink>} />
                <ul className="-my-2.5 divide-y divide-line">
                  {recent.map(({ mimeType, ...r }) => (
                    <ConversionRow key={r.id} item={{ ...r, hasFile: mimeType !== null }} />
                  ))}
                </ul>
              </Card>
            ) : null}
            {otherSessions.length > 0 ? (
              <Card>
                <CardHeader
                  title="Earlier sessions"
                  action={<TextLink href="/convert/sessions">View all</TextLink>}
                />
                <SessionList sessions={otherSessions} />
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>
    </WorkspaceShell>
  );
}
