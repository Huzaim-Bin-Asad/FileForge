"use client";

import { useState, type FormEvent } from "react";
import StyleFields, { SelectField } from "@/components/templates/StyleFields";
import StylePreview from "@/components/templates/StylePreview";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { contrastRatio } from "@/lib/appearance";
import { messageOf } from "@/lib/apiError";
import { STYLED_FORMATS, STYLE_FIELDS, fitStyle, type OutputStyle, type StyledFormat } from "@/lib/converters/style";
import { FORMAT_NAMES } from "@/lib/tools";

/** Below this, text is hard to make out even when large. */
const READABLE = 3;

export function hardToRead(style: OutputStyle, format: StyledFormat, hasTables = true): string | null {
  const page = STYLE_FIELDS[format].has("background") ? style.background : "#ffffff";
  const parts = [
    contrastRatio(style.textColor, page) < READABLE && "text",
    contrastRatio(style.headingColor, page) < READABLE && "headings",
    hasTables && style.firstRowHeader && contrastRatio(style.headerText, style.headerFill) < READABLE && "the table header",
    hasTables && style.banded && contrastRatio(style.textColor, style.bandFill) < READABLE && "striped rows",
  ].filter((part) => part !== false);
  return parts.length ? `These colors are close together, so ${parts.join(", ")} may be hard to read.` : null;
}

export interface EditedStyle {
  name: string;
  format: StyledFormat;
  style: OutputStyle;
}

/** The form for making or changing a saved template, beside a sample of it. */
export default function StyleEditor({
  initial,
  chooseFormat = false,
  onSubmit,
  onCancel,
}: {
  initial: EditedStyle;
  /** Offer the format too, for a template that isn't tied to a conversion yet. */
  chooseFormat?: boolean;
  /** Rejects with a displayable message to keep the form open. */
  onSubmit: (edited: EditedStyle) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [format, setFormat] = useState(initial.format);
  const [style, setStyle] = useState(initial.style);
  const [tablesOpen, setTablesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const warning = hardToRead(style, format);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ name: name.trim(), format, style });
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-5xl">
      <div className="grid gap-6 md:grid-cols-2 lg:gap-10">
        <div className="min-w-0 space-y-3 self-start md:sticky md:top-24 md:order-2">
          <StylePreview style={style} format={format} withTable={tablesOpen} />
          <p className="text-sm text-ink-muted">A sample. Your files keep their own content.</p>
          {warning ? <Alert variant="warning">{warning}</Alert> : null}
        </div>
        <div className="min-w-0 space-y-5">
          {chooseFormat ? (
            <SelectField
              label="For"
              value={format}
              options={STYLED_FORMATS.map((f) => ({ value: f, label: `${FORMAT_NAMES[f]} files` }))}
              onChange={(next) => {
                setFormat(next);
                setStyle(fitStyle(style, next));
                setTablesOpen(false);
              }}
            />
          ) : null}
          <StyleFields key={format} format={format} style={style} onChange={setStyle} onTablesOpen={setTablesOpen} />
        </div>
      </div>

      <div className="mt-6 space-y-4 border-t border-line pt-5">
        <Input label="Template name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" required />
        {error ? <Alert>{error}</Alert> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={!name.trim()}>
            Save template
          </Button>
        </div>
      </div>
    </form>
  );
}
