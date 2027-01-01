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

function hardToRead(style: OutputStyle, format: StyledFormat): string | null {
  const page = STYLE_FIELDS[format].has("background") ? style.background : "#ffffff";
  const parts = [
    contrastRatio(style.textColor, page) < READABLE && "text",
    contrastRatio(style.headingColor, page) < READABLE && "headings",
    style.firstRowHeader && contrastRatio(style.headerText, style.headerFill) < READABLE && "the table header",
    style.banded && contrastRatio(style.textColor, style.bandFill) < READABLE && "striped rows",
  ].filter((part) => part !== false);
  return parts.length ? `These colors are close together, so ${parts.join(", ")} may be hard to read.` : null;
}

export interface EditedStyle {
  name: string;
  format: StyledFormat;
  style: OutputStyle;
}

/** The form inside the "customize" and "edit template" dialogs. */
export default function StyleEditor({
  initial,
  chooseFormat = false,
  nameOptional = false,
  submitLabel,
  onSubmit,
}: {
  initial: EditedStyle;
  /** Offer the format too, for a template that isn't tied to a conversion yet. */
  chooseFormat?: boolean;
  /** Without a name the style is used once and not saved. */
  nameOptional?: boolean;
  submitLabel: string;
  /** Rejects with a displayable message to keep the form open. */
  onSubmit: (edited: EditedStyle) => Promise<void>;
}) {
  const [name, setName] = useState(initial.name);
  const [format, setFormat] = useState(initial.format);
  const [style, setStyle] = useState(initial.style);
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
    <form onSubmit={submit}>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="min-w-0 space-y-3 self-start md:sticky md:top-0 md:order-2">
          <StylePreview style={style} format={format} />
          <p className="text-sm text-ink-muted">A sample. Your file keeps its own text and tables.</p>
          {warning ? <Alert variant="warning">{warning}</Alert> : null}
        </div>
        <div className="min-w-0 space-y-5">
          {chooseFormat ? (
            <SelectField
              label="For"
              value={format}
              options={STYLED_FORMATS.map((f) => ({ value: f, label: `${FORMAT_NAMES[f]} files` }))}
              onChange={(next) => {
                setFormat(next as StyledFormat);
                setStyle(fitStyle(style, next as StyledFormat));
              }}
            />
          ) : null}
          <StyleFields format={format} style={style} onChange={setStyle} />
        </div>
      </div>

      <div className="mt-6 space-y-4 border-t border-line pt-5">
        <Input
          label={nameOptional ? "Template name (optional)" : "Template name"}
          hint={nameOptional ? "Name it to save it and use it again." : undefined}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          autoComplete="off"
          required={!nameOptional}
        />
        {error ? <Alert>{error}</Alert> : null}
        <div className="flex justify-end">
          <Button type="submit" loading={busy} disabled={!nameOptional && !name.trim()} className="w-full sm:w-auto">
            {nameOptional && name.trim() ? "Save and use" : submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
