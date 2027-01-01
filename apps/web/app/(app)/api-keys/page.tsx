import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { apiKeys } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { apiExamples, getAppUrl } from "@/lib/apiExamples";
import { maskApiKey } from "@/lib/apiKeys";
import CodeBlock from "@/components/site/CodeBlock";
import { ButtonLink } from "@/components/ui/Button";
import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import ApiKeysManager from "@/components/workspace/ApiKeysManager";

export const metadata = {
  title: "API keys | FileForge",
};

export default async function ApiKeysPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/api-keys");
  }

  const rows = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      createdAt: apiKeys.createdAt,
      lastUsedAt: apiKeys.lastUsedAt,
    })
    .from(apiKeys)
    .where(eq(apiKeys.userId, user.id))
    .orderBy(desc(apiKeys.createdAt));

  const keys = rows.map((r) => ({
    id: r.id,
    name: r.name,
    masked: maskApiKey(r.keyPrefix),
    createdAt: r.createdAt.toISOString(),
    lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
  }));

  const examples = apiExamples(getAppUrl());

  return (
    <WorkspaceShell
      title="API keys"
      subtitle="A key lets a script or another app convert files as your account."
    >
      <ApiKeysManager keys={keys} />

      <section className="mt-12">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">Convert a file in three calls</h2>
          <ButtonLink href="/docs" variant="secondary" size="sm">
            Full API docs
          </ButtonLink>
        </div>
        <div className="space-y-3">
          <CodeBlock title="1. Submit a file" code={examples.submit} />
          <CodeBlock title="2. Check the job until it’s completed" code={examples.poll} />
          <CodeBlock title="3. Download the result" code={examples.download} />
        </div>
      </section>
    </WorkspaceShell>
  );
}
