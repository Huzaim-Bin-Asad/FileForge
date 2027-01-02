"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, FileUp, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { FilePicker } from "@/components/convert/FileDropzone";
import { FormatTag } from "@/components/convert/FormatIcon";
import StyleEditor, { type EditedStyle } from "@/components/templates/StyleEditor";
import { SelectField } from "@/components/templates/StyleFields";
import StyleThumb from "@/components/templates/StyleThumb";
import Alert from "@/components/ui/Alert";
import Button, { iconButtonClass } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Card";
import ConfirmModal from "@/components/ui/ConfirmModal";
import Menu from "@/components/ui/Menu";
import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import { messageOf, sendJson } from "@/lib/apiError";
import { fetchWithAuth } from "@/lib/auth/fetchWithAuth";
import { DEFAULT_STYLE, STYLED_FORMATS, STYLE_PRESETS, getPresetStyle, type OutputStyle, type StyledFormat } from "@/lib/converters/style";
import type { Template } from "@/lib/templates";
import { toast } from "@/lib/toast";
import { FORMAT_NAMES } from "@/lib/tools";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

interface Draft extends EditedStyle {
  /** Set when changing a saved template instead of making one. */
  id?: string;
  description?: string;
}

const copyName = (name: string) => `${name.slice(0, 55)} copy`;

async function readStyle(file: File): Promise<{ format: StyledFormat; style: OutputStyle }> {
  const body = new FormData();
  body.append("file", file);
  let response: Response;
  try {
    response = await fetchWithAuth("/api/templates/from-file", { method: "POST", body });
  } catch {
    throw new Error("Couldn’t reach FileForge. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "We couldn’t read the style of that file.");
  return data;
}

function FromFile({ onRead }: { onRead: (draft: Draft) => void }) {
  const [reading, setReading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function read(file: File) {
    if (reading) return;
    setReading(file.name);
    setError(null);
    try {
      const { format, style } = await readStyle(file);
      onRead({
        format,
        style,
        name: file.name.replace(/\.[^.]+$/, "").slice(0, 60),
        description: `Based on ${file.name}. Check it over, then save.`,
      });
    } catch (err) {
      setError(messageOf(err));
      setReading(null);
    }
  }

  return (
    <div className="space-y-4">
      <FilePicker
        accept=".xlsx,.docx,.pptx"
        onFilesSelect={([file]) => read(file!)}
        className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line-strong px-4 py-6 text-center hover:border-ink data-dragging:border-solid data-dragging:border-ember-deep data-dragging:bg-ember-soft"
      >
        {reading ? (
          <Loader2 className="h-6 w-6 animate-spin text-ember-deep" aria-hidden="true" />
        ) : (
          <FileUp className="h-6 w-6 text-ink-muted" aria-hidden="true" />
        )}
        <span className="max-w-full font-semibold break-words text-ink" role="status">
          {reading ? `Reading ${reading}…` : "Choose or drop a file"}
        </span>
        <span className="text-sm text-ink-muted">Excel, Word or PowerPoint, up to {MAX_UPLOAD_LABEL}</span>
      </FilePicker>
      {error ? <Alert>{error}</Alert> : null}
      <p className="text-sm text-ink-muted">
        We copy its fonts, colors and table style, and don’t keep the file. Logos, pictures and formulas aren’t copied.
      </p>
    </div>
  );
}

export default function TemplatesManager({ templates }: { templates: Template[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState<Template | null>(null);
  const [format, setFormat] = useState<StyledFormat>("xlsx");

  function openDraft(next: Draft) {
    setDraft(next);
    window.scrollTo(0, 0);
  }

  const actions = (
    <div className="flex flex-wrap justify-center gap-2">
      <Button onClick={() => openDraft({ name: "", format: "xlsx", style: DEFAULT_STYLE })}>
        <Plus className="h-4.5 w-4.5" aria-hidden="true" />
        New template
      </Button>
      <Button variant="secondary" aria-expanded={importing} onClick={() => setImporting((open) => !open)}>
        <FileUp className="h-4.5 w-4.5" aria-hidden="true" />
        From a file
      </Button>
    </div>
  );

  async function save({ name, format: target, style }: EditedStyle) {
    if (draft?.id) await sendJson(`/api/templates/${draft.id}`, "PATCH", { name, style });
    else await sendJson("/api/templates", "POST", { name, format: target, style });
    setDraft(null);
    router.refresh();
    toast.success(`Saved ${name}`);
  }

  if (draft) {
    return (
      <WorkspaceShell
        title={draft.id ? "Edit template" : "New template"}
        subtitle={draft.description ?? "A style for your converted files."}
        action={
          <Button variant="secondary" onClick={() => setDraft(null)}>
            <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
            All templates
          </Button>
        }
      >
        <StyleEditor initial={draft} chooseFormat={!draft.id} onSubmit={save} onCancel={() => setDraft(null)} />
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      title="Templates"
      subtitle="Styles for your converted files. Pick one whenever you convert."
      action={templates.length > 0 ? actions : null}
    >
      {importing ? (
        <section aria-labelledby="from-file" className="mb-8 max-w-xl rounded-xl border border-line bg-surface-elevated p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="from-file" className="text-lg font-semibold text-ink">
              Copy a file’s look
            </h2>
            <Button variant="ghost" size="sm" onClick={() => setImporting(false)}>
              Close
            </Button>
          </div>
          <FromFile
            onRead={(next) => {
              setImporting(false);
              openDraft(next);
            }}
          />
        </section>
      ) : null}

      <section aria-labelledby="mine">
        <h2 id="mine" className="mb-3 text-lg font-semibold text-ink">
          Your templates
        </h2>
        {templates.length === 0 ? (
          <EmptyState title="No templates yet" action={actions}>
            Make one from scratch, copy the look of a file you have, or customize a ready-made style below.
          </EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((t) => (
              <li key={t.id} className="min-w-0 rounded-xl border border-line bg-surface-elevated p-3">
                <StyleThumb style={t.style} format={t.format} />
                <div className="mt-3 flex items-center gap-2.5">
                  <FormatTag ext={t.format} />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-semibold text-ink" title={t.name}>
                      {t.name}
                    </h3>
                    <p className="text-sm text-ink-muted">{FORMAT_NAMES[t.format]}</p>
                  </div>
                  <Menu
                    label={`Actions for ${t.name}`}
                    trigger={<MoreHorizontal className="h-5 w-5" aria-hidden="true" />}
                    triggerClassName={iconButtonClass}
                    items={[
                      { label: "Edit", Icon: Pencil, onSelect: () => openDraft(t) },
                      { label: "Duplicate", Icon: Copy, onSelect: () => openDraft({ name: copyName(t.name), format: t.format, style: t.style }) },
                      { label: "Delete", Icon: Trash2, danger: true, onSelect: () => setDeleting(t) },
                    ]}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="ready-made" className="mt-10">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="ready-made" className="text-lg font-semibold text-ink">
              Ready-made styles
            </h2>
            <p className="text-sm text-ink-muted">Use them as they are when you convert, or start from one.</p>
          </div>
          <div className="w-full sm:w-44">
            <SelectField
              label="Show for"
              value={format}
              options={STYLED_FORMATS.map((f) => ({ value: f, label: FORMAT_NAMES[f]! }))}
              onChange={setFormat}
            />
          </div>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STYLE_PRESETS.map((preset) => {
            const style = getPresetStyle(preset.key, format)!;
            return (
              <li key={preset.key} className="flex min-w-0 flex-col rounded-xl border border-line bg-surface-elevated p-3">
                <StyleThumb style={style} format={format} />
                <h3 className="mt-3 font-semibold text-ink">{preset.name}</h3>
                <p className="mb-3 text-sm text-ink-muted">{preset.description}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-auto self-start"
                  aria-label={`Customize ${preset.name}`}
                  onClick={() => openDraft({ name: copyName(preset.name), format, style })}
                >
                  Customize
                </Button>
              </li>
            );
          })}
        </ul>
      </section>

      <ConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete this template?"
        confirmLabel="Delete"
        onConfirm={async () => {
          await sendJson(`/api/templates/${deleting!.id}`, "DELETE");
          setDeleting(null);
          router.refresh();
          toast.success("Template deleted");
        }}
      >
        <span className="font-medium text-ink">{deleting?.name}</span> will be removed. Files you already converted with it stay as they are.
      </ConfirmModal>
    </WorkspaceShell>
  );
}
