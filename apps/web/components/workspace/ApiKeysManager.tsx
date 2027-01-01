"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import CodeBlock from "@/components/site/CodeBlock";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Card, { EmptyState } from "@/components/ui/Card";
import ConfirmModal from "@/components/ui/ConfirmModal";
import Modal from "@/components/ui/Modal";
import NameForm from "@/components/workspace/NameForm";
import { sendJson } from "@/lib/apiError";
import { relativeTime } from "@/lib/dashboard/stats";
import { toast } from "@/lib/toast";

interface ApiKey {
  id: string;
  name: string;
  masked: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export default function ApiKeysManager({ keys }: { keys: ApiKey[] }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const [newSecret, setNewSecret] = useState<string | null>(null);

  const generate = (
    <Button onClick={() => setCreating(true)}>
      <Plus className="h-4.5 w-4.5" aria-hidden="true" />
      Generate key
    </Button>
  );

  return (
    <>
      {keys.length === 0 ? (
        <EmptyState title="No keys yet" action={generate}>
          Generate a key to convert files from a script or another app.
        </EmptyState>
      ) : (
        <>
          <div className="mb-4">{generate}</div>
          <Card className="py-1.5 sm:py-1.5">
            <ul className="divide-y divide-line">
              {keys.map((k) => (
                <li key={k.id} className="flex items-center gap-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{k.name}</p>
                    <p className="truncate font-mono text-sm text-ink-muted">{k.masked}</p>
                    <p className="mt-0.5 text-sm text-ink-muted" suppressHydrationWarning>
                      {k.lastUsedAt
                        ? `Last used ${relativeTime(new Date(k.lastUsedAt)).toLowerCase()}`
                        : "Never used"}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Revoke ${k.name}`}
                    onClick={() => setRevoking(k)}
                  >
                    Revoke
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="Generate an API key" size="sm">
        <NameForm
          label="Name"
          hint="Where you’ll use it, such as “Production server”."
          submitLabel="Generate"
          onSubmit={async (name) => {
            const { secret } = await sendJson<{ secret: string }>("/api/keys", "POST", { name });
            setCreating(false);
            setNewSecret(secret);
            router.refresh();
          }}
        />
      </Modal>

      <Modal open={!!newSecret} onClose={() => setNewSecret(null)} title="Copy your new key">
        <div className="space-y-4">
          <Alert variant="warning">
            This is the only time the full key is shown. Store it somewhere safe before you close
            this.
          </Alert>
          <CodeBlock title="API key" code={newSecret ?? ""} />
          <div className="flex justify-end">
            <Button onClick={() => setNewSecret(null)}>I’ve saved it</Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={!!revoking}
        onClose={() => setRevoking(null)}
        title="Revoke this key?"
        confirmLabel="Revoke"
        onConfirm={async () => {
          await sendJson(`/api/keys/${revoking!.id}`, "DELETE");
          setRevoking(null);
          router.refresh();
          toast.success("Key revoked");
        }}
      >
        Anything using <span className="font-medium text-ink">{revoking?.name}</span> will stop
        working straight away. This can’t be undone.
      </ConfirmModal>
    </>
  );
}
