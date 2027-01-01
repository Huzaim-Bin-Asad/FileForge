"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderOpen, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import Button, { iconButtonClass } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Card";
import ConfirmModal from "@/components/ui/ConfirmModal";
import Menu from "@/components/ui/Menu";
import Modal from "@/components/ui/Modal";
import NameForm from "@/components/workspace/NameForm";
import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import { sendJson } from "@/lib/apiError";
import { toast } from "@/lib/toast";

interface Collection {
  id: string;
  name: string;
  itemCount: number;
}

export default function CollectionsManager({ collections }: { collections: Collection[] }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<Collection | null>(null);
  const [deleting, setDeleting] = useState<Collection | null>(null);

  const newButton = (
    <Button onClick={() => setCreating(true)}>
      <Plus className="h-4.5 w-4.5" aria-hidden="true" />
      New collection
    </Button>
  );

  return (
    <WorkspaceShell
      title="Collections"
      subtitle="Group related conversions so they’re easy to find later."
      action={collections.length > 0 ? newButton : null}
    >
      {collections.length === 0 ? (
        <EmptyState title="No collections yet" action={newButton}>
          Make one, then add files to it while converting or from your history.
        </EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((c) => (
            <li
              key={c.id}
              className="relative flex min-w-0 items-start gap-3 rounded-xl border border-line bg-surface-elevated p-4 transition-colors hover:border-line-strong"
            >
              <FolderOpen className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                {/* The link's ::after covers the card, so all of it is clickable. */}
                <Link
                  href={`/collections/${c.id}`}
                  className="block truncate font-semibold text-ink after:absolute after:inset-0 after:rounded-xl"
                >
                  {c.name}
                </Link>
                <p className="mt-0.5 text-sm text-ink-muted">
                  {c.itemCount} {c.itemCount === 1 ? "conversion" : "conversions"}
                </p>
              </div>
              <Menu
                className="z-10 -my-1.5 -mr-1.5"
                label={`Actions for ${c.name}`}
                trigger={<MoreHorizontal className="h-5 w-5" aria-hidden="true" />}
                triggerClassName={iconButtonClass}
                items={[
                  { label: "Rename", Icon: Pencil, onSelect: () => setRenaming(c) },
                  { label: "Delete", Icon: Trash2, danger: true, onSelect: () => setDeleting(c) },
                ]}
              />
            </li>
          ))}
        </ul>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="New collection" size="sm">
        <NameForm
          label="Name"
          submitLabel="Create"
          onSubmit={async (name) => {
            await sendJson("/api/collections", "POST", { name });
            setCreating(false);
            router.refresh();
            toast.success(`Created ${name}`);
          }}
        />
      </Modal>

      <Modal open={!!renaming} onClose={() => setRenaming(null)} title="Rename collection" size="sm">
        <NameForm
          label="Name"
          initialValue={renaming?.name}
          submitLabel="Save"
          onSubmit={async (name) => {
            await sendJson(`/api/collections/${renaming!.id}`, "PATCH", { name });
            setRenaming(null);
            router.refresh();
            toast.success("Collection renamed");
          }}
        />
      </Modal>

      <ConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete this collection?"
        confirmLabel="Delete"
        onConfirm={async () => {
          await sendJson(`/api/collections/${deleting!.id}`, "DELETE");
          setDeleting(null);
          router.refresh();
          toast.success("Collection deleted");
        }}
      >
        <span className="font-medium text-ink">{deleting?.name}</span> will be removed. The
        conversions in it stay in your history.
      </ConfirmModal>
    </WorkspaceShell>
  );
}
