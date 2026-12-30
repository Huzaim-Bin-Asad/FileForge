"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, FolderInput, Loader2, MoreHorizontal, Trash2 } from "lucide-react";
import Button, { ButtonLink, iconButtonClass } from "@/components/ui/Button";
import Card, { EmptyState } from "@/components/ui/Card";
import ConfirmModal from "@/components/ui/ConfirmModal";
import Dropdown from "@/components/ui/Dropdown";
import Menu from "@/components/ui/Menu";
import Modal from "@/components/ui/Modal";
import ConversionRow, { type ConversionRowData } from "@/components/workspace/ConversionRow";
import { messageOf, sendJson } from "@/lib/apiError";
import { FORMAT_NAMES } from "@/lib/tools";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

interface Item extends ConversionRowData {
  collectionId: string | null;
  collectionName?: string | null;
}

interface CollectionRef {
  id: string;
  name: string;
}

const REMOVE = "__remove__";

/**
 * Saved conversions with search, filing and delete. Used by History and by a
 * collection's page. The filters live in the URL and run in the database, so
 * they reach every saved file and not only the page on screen.
 */
export default function HistoryList({
  items,
  collections,
  formats,
  query,
  format,
  page,
  hasOlder,
}: {
  items: Item[];
  collections: CollectionRef[];
  /** Target formats that can be filtered on. */
  formats: string[];
  query: string;
  format: string;
  page: number;
  hasOlder: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(query);
  const [filtering, startTransition] = useTransition();
  const timer = useRef<number>(undefined);
  const [moving, setMoving] = useState<Item | null>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function href(q: string, f: string, toPage = 1) {
    const next = new URLSearchParams();
    if (q.trim()) next.set("q", q.trim());
    if (f) next.set("format", f);
    if (toPage > 1) next.set("page", String(toPage));
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }

  function apply(q: string, f: string) {
    window.clearTimeout(timer.current);
    startTransition(() => router.replace(href(q, f), { scroll: false }));
  }

  function search(value: string) {
    setText(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => apply(value, format), 250);
  }

  async function move(collectionId: string | null) {
    if (!moving) return;
    setPendingId(collectionId ?? REMOVE);
    try {
      await sendJson(`/api/conversions/${moving.id}`, "PATCH", { collectionId });
      setMoving(null);
      router.refresh();
      toast.success(
        collectionId
          ? `Moved to ${collections.find((c) => c.id === collectionId)?.name ?? "collection"}`
          : "Removed from collection"
      );
    } catch (e) {
      // The dialog stays open so the choice can be retried.
      toast.error(messageOf(e));
    } finally {
      setPendingId(null);
    }
  }

  async function remove() {
    if (!deleting) return;
    await sendJson(`/api/conversions/${deleting.id}`, "DELETE");
    setDeleting(null);
    router.refresh();
    toast.success("Conversion deleted");
    // The row that opened the dialog is about to disappear.
    document.getElementById("history-search")?.focus();
  }

  return (
    <>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input
          id="history-search"
          type="search"
          value={text}
          maxLength={200}
          onChange={(e) => search(e.target.value)}
          placeholder="Search by filename"
          aria-label="Search by filename"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface-elevated px-3.5 text-base text-ink placeholder:text-ink-muted"
        />
        <Dropdown
          label="Converted to"
          placeholder="Any format"
          value={format}
          onChange={(next) => apply(text, next)}
          options={[
            { value: "", label: "Any format" },
            ...formats.map((f) => ({ value: f, label: `To ${FORMAT_NAMES[f] ?? f}` })),
          ]}
          className="sm:w-44"
        />
      </div>

      <p role="status" className="sr-only">
        {filtering ? "Searching" : `${items.length} conversions shown`}
      </p>

      {items.length === 0 ? (
        <EmptyState
          title="No matches"
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setText("");
                apply("", "");
              }}
            >
              Clear filters
            </Button>
          }
        >
          {query || format ? "No saved conversion matches your search." : "There is nothing on this page."}
        </EmptyState>
      ) : (
        <Card className={cn("py-1.5 transition-opacity sm:py-1.5", filtering && "opacity-60")}>
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <ConversionRow
                key={item.id}
                item={item}
                note={item.collectionName ? ` · in ${item.collectionName}` : null}
                actions={
                  <Menu
                    label={`More actions for ${item.originalFilename}`}
                    trigger={<MoreHorizontal className="h-5 w-5" aria-hidden="true" />}
                    triggerClassName={iconButtonClass}
                    items={[
                      ...(collections.length > 0
                        ? [{ label: "Move to collection", Icon: FolderInput, onSelect: () => setMoving(item) }]
                        : []),
                      { label: "Delete", Icon: Trash2, danger: true, onSelect: () => setDeleting(item) },
                    ]}
                  />
                }
              />
            ))}
          </ul>
        </Card>
      )}
      {page > 1 || hasOlder ? (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
          {page > 1 ? (
            <ButtonLink href={href(query, format, page - 1)} variant="secondary">
              Newer
            </ButtonLink>
          ) : (
            <span />
          )}
          <span className="text-sm text-ink-muted">Page {page}</span>
          {hasOlder ? (
            <ButtonLink href={href(query, format, page + 1)} variant="secondary">
              Older
            </ButtonLink>
          ) : (
            <span />
          )}
        </nav>
      ) : null}

      <Modal
        open={!!moving}
        onClose={() => setMoving(null)}
        title="Move to collection"
        description={moving?.originalFilename}
        size="sm"
      >
        <ul className="-mx-2">
          {[
            ...collections,
            ...(moving?.collectionId ? [{ id: REMOVE, name: "Remove from collection" }] : []),
          ].map((c) => {
            const active = moving?.collectionId === c.id;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => move(c.id === REMOVE ? null : c.id)}
                  disabled={pendingId !== null || active}
                  aria-current={active || undefined}
                  className={cn(
                    "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-[15px] text-ink transition-colors enabled:hover:bg-hover",
                    active && "font-semibold",
                    c.id === REMOVE && "mt-1 text-ink-muted"
                  )}
                >
                  <span className="truncate">{c.name}</span>
                  {pendingId === c.id ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-label="Moving" />
                  ) : active ? (
                    <Check className="h-4 w-4 shrink-0" aria-label="Current collection" />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>

      <ConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        title="Delete this conversion?"
        confirmLabel="Delete"
      >
        <span className="font-medium text-ink">{deleting?.originalFilename}</span> and its converted
        file will be removed from your account. This can’t be undone.
      </ConfirmModal>
    </>
  );
}
