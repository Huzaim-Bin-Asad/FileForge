"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { hardToRead } from "@/components/templates/StyleEditor";
import StyleFields from "@/components/templates/StyleFields";
import StylePreview from "@/components/templates/StylePreview";
import { templateChoice } from "@/components/templates/styleTiles";
import type { StyleChoice } from "@/components/templates/useStyleChoice";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { messageOf, sendJson } from "@/lib/apiError";
import { PLAIN_STYLE, fitStyle, type OutputStyle, type StyledFormat } from "@/lib/converters/style";
import type { Template } from "@/lib/templates";
import { toast } from "@/lib/toast";
import { FORMAT_NAMES } from "@/lib/tools";

/** Takes the style picker's place while a style is changed. Each change applies at once. */
export default function StyleCustomizer({
  format,
  choice,
  start,
  onChange,
  onClose,
  shownIn,
  disabled,
}: {
  format: StyledFormat;
  choice: StyleChoice;
  /** The chosen style's look. Null for plain output. */
  start: OutputStyle | null;
  onChange: (choice: StyleChoice) => void;
  onClose: () => void;
  shownIn?: { hasTables: boolean };
  disabled?: boolean;
}) {
  const router = useRouter();
  const [before] = useState(choice);
  // Word's plain files are A4, and the rest of the plain look is shared.
  const style = start ?? fitStyle(format === "docx" ? { ...PLAIN_STYLE, pageSize: "a4" } : PLAIN_STYLE, format);
  const [name, setName] = useState("");
  const [tablesOpen, setTablesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasTables = shownIn?.hasTables ?? true;
  const warning = hardToRead(style, format, hasTables);

  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { template } = await sendJson<{ template: Template }>("/api/templates", "POST", { name: name.trim(), format, style });
      onChange(templateChoice(template));
      toast.success(`Saved ${template.name} to your templates`);
      router.refresh();
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-1">
        <Button variant="ghost" size="sm" className="-ml-2 px-2" aria-label="Back to all styles" onClick={onClose}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <h2 ref={title} tabIndex={-1} className="font-semibold text-ink outline-none">
          Customize {FORMAT_NAMES[format]} style
        </h2>
      </div>
      <fieldset disabled={disabled || busy} className="min-w-0 space-y-5">
        <legend className="sr-only">{FORMAT_NAMES[format]} style</legend>
        {shownIn ? null : <StylePreview style={style} format={format} withTable={tablesOpen} />}
        <StyleFields
          format={format}
          style={style}
          hasTables={hasTables}
          onTablesOpen={setTablesOpen}
          onChange={(next) => onChange({ kind: "custom", id: null, name: null, format, style: next })}
        />
        {warning ? <Alert variant="warning">{warning}</Alert> : null}
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
          <Button variant="secondary" size="sm" disabled={choice === before} onClick={() => onChange(before)}>
            Undo changes
          </Button>
        </div>
        <form onSubmit={save} className="space-y-3 border-t border-line pt-4">
          <Input label="Save as a template" hint="Name it to use this style again." value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" />
          {error ? <Alert>{error}</Alert> : null}
          <Button type="submit" variant="secondary" size="sm" loading={busy} disabled={!name.trim()}>
            Save template
          </Button>
        </form>
      </fieldset>
    </div>
  );
}
