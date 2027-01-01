import { redirect } from "next/navigation";
import { listConversions, type ListSearchParams } from "@/lib/conversionList";
import { getSessionUser } from "@/lib/auth/session";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Card";
import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import HistoryList from "@/components/workspace/HistoryList";

export const metadata = {
  title: "History | FileForge",
};

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<ListSearchParams>;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/history");
  }

  const { formats, ...list } = await listConversions(user.id, await searchParams);

  return (
    <WorkspaceShell
      title="History"
      subtitle="Every file you convert is saved here so you can download it again."
      action={
        formats.length > 0 ? (
          <ButtonLink href="/convert/sessions" variant="secondary">
            View by session
          </ButtonLink>
        ) : null
      }
    >
      {formats.length === 0 ? (
        <EmptyState
          title="No conversions yet"
          action={
            <ButtonLink href="/convert" prefetch={false}>
              Convert a file
            </ButtonLink>
          }
        >
          Files you convert will be listed here.
        </EmptyState>
      ) : (
        <HistoryList {...list} formats={formats} />
      )}
    </WorkspaceShell>
  );
}
