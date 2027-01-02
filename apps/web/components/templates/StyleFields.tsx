"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import HexField from "@/components/settings/HexField";
import Checkbox from "@/components/ui/Checkbox";
import ColorPicker from "@/components/ui/ColorPicker";
import Dropdown, { type DropdownOption } from "@/components/ui/Dropdown";
import Segmented from "@/components/ui/Segmented";
import { sixDigits } from "@/lib/color";
import { MAX_FONT_SIZE, MIN_FONT_SIZE, STYLE_FIELDS, fontLabel, fontsFor, type OutputStyle, type StyledFormat } from "@/lib/converters/style";
import { screenFont } from "@/lib/screenFonts";

export function SelectField<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <p aria-hidden="true" className="mb-1.5 text-sm font-medium text-ink">
        {label}
      </p>
      <Dropdown label={label} value={value} options={options} onChange={onChange} className="block" />
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  return (
    <div>
      <p aria-hidden="true" className="mb-1.5 text-sm font-medium text-ink">
        {label}
      </p>
      <div className="flex items-start gap-2">
        <ColorPicker label={`${label} picker`} value={value} onChange={onChange} className="h-10 w-11 rounded-lg" />
        <HexField label={`${label} hex code`} value={value} onChange={(hex) => onChange(sixDigits(hex))} />
      </div>
    </div>
  );
}

function ChoiceField<T extends string>({ label, ...rest }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div>
      <p aria-hidden="true" className="mb-1.5 text-sm font-medium text-ink">
        {label}
      </p>
      <Segmented label={label} {...rest} />
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-t border-line pt-4 first:border-0 first:pt-0">
      <h3 className="font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}

const option = <T extends string>(value: T, label: string) => ({ value, label });

/** What headings are called where the format has its own word for them. */
const HEADING_LABELS: Partial<Record<StyledFormat, string>> = { xlsx: "Title rows", pptx: "Slide titles", epub: "Chapter titles" };
type Part = "text" | "page" | "tables";
/** What matters most in each format comes first. */
const ORDER: Record<StyledFormat, Part[]> = {
  xlsx: ["tables", "text"],
  docx: ["text", "page", "tables"],
  pdf: ["text", "page", "tables"],
  pptx: ["page", "text", "tables"],
  html: ["page", "text", "tables"],
  epub: ["text", "tables"],
};
const GRID = "grid gap-4 @md:grid-cols-2";

/** The controls that suit a format, leading with what it is mostly made of. */
export default function StyleFields({
  format,
  style,
  onChange,
  hasTables = true,
  onTablesOpen,
}: {
  format: StyledFormat;
  style: OutputStyle;
  onChange: (style: OutputStyle) => void;
  /** False when the file is known to have none, so there is nothing to set. */
  hasTables?: boolean;
  onTablesOpen?: (open: boolean) => void;
}) {
  const has = (field: keyof OutputStyle) => STYLE_FIELDS[format].has(field);
  const set = <K extends keyof OutputStyle>(key: K) => (value: OutputStyle[K]) => onChange({ ...style, [key]: value });
  const sizes = Array.from({ length: MAX_FONT_SIZE - MIN_FONT_SIZE + 1 }, (_, i) => MIN_FONT_SIZE + i);

  const text = (
    <Group key="text" title="Text">
      <div className={GRID}>
        <SelectField
          label="Font"
          value={style.font}
          onChange={set("font")}
          options={fontsFor(format).map((key) => ({ ...option(key, fontLabel(key, format)), style: { fontFamily: screenFont(key) } }))}
        />
        {has("fontSize") ? (
          <SelectField
            label="Text size"
            value={String(style.fontSize)}
            onChange={(size) => set("fontSize")(Number(size))}
            options={sizes.map((size) => option(String(size), `${size} pt`))}
          />
        ) : null}
        <ColorField label={HEADING_LABELS[format] ?? "Headings"} value={style.headingColor} onChange={set("headingColor")} />
        <ColorField label="Text" value={style.textColor} onChange={set("textColor")} />
      </div>
      {has("spacing") ? (
        <ChoiceField
          label="Line spacing"
          value={style.spacing}
          onChange={set("spacing")}
          options={[option("tight", "Tight"), option("normal", "Normal"), option("relaxed", "Relaxed")]}
        />
      ) : null}
    </Group>
  );

  const page = (
    <Group key="page" title={format === "pptx" ? "Slides" : "Page"}>
      {has("background") ? <ColorField label="Background" value={style.background} onChange={set("background")} /> : null}
      {has("pageSize") ? (
        <ChoiceField label="Page size" value={style.pageSize} onChange={set("pageSize")} options={[option("a4", "A4"), option("letter", "US Letter")]} />
      ) : null}
      {has("margins") ? (
        <ChoiceField
          label="Margins"
          value={style.margins}
          onChange={set("margins")}
          options={[option("narrow", "Narrow"), option("normal", "Normal"), option("wide", "Wide")]}
        />
      ) : null}
      {has("width") ? (
        <ChoiceField
          label="Text width"
          value={style.width}
          onChange={set("width")}
          options={[option("narrow", "Narrow"), option("medium", "Medium"), option("full", "Full")]}
        />
      ) : null}
      {has("pageNumbers") ? <Checkbox label="Page numbers" checked={style.pageNumbers} onChange={set("pageNumbers")} /> : null}
    </Group>
  );

  const tableFields = (
    <>
      <div>
        <Checkbox
          label="First row is the header"
          hint="Turn this off if your tables start straight with data."
          checked={style.firstRowHeader}
          onChange={set("firstRowHeader")}
        />
        {has("freezeHeader") ? <Checkbox label="Keep the header in view when scrolling" checked={style.freezeHeader} onChange={set("freezeHeader")} /> : null}
        {has("filters") ? <Checkbox label="Add filter buttons to the header" checked={style.filters} onChange={set("filters")} /> : null}
        <Checkbox label="Striped rows" checked={style.banded} onChange={set("banded")} />
      </div>
      <ChoiceField
        label="Borders"
        value={style.borders}
        onChange={set("borders")}
        options={[option("all", "All"), option("rows", "Rows"), option("none", "None")]}
      />
      <div className={GRID}>
        <ColorField label="Header fill" value={style.headerFill} onChange={set("headerFill")} />
        <ColorField label="Header text" value={style.headerText} onChange={set("headerText")} />
        {style.banded ? <ColorField label="Stripes" value={style.bandFill} onChange={set("bandFill")} /> : null}
        {style.borders !== "none" ? <ColorField label="Border color" value={style.borderColor} onChange={set("borderColor")} /> : null}
      </div>
    </>
  );
  const tables = !hasTables ? null : format === "xlsx" ? (
    <Group key="tables" title="Rows and columns">
      {tableFields}
    </Group>
  ) : (
    <details key="tables" className="group border-t border-line pt-2" onToggle={(e) => onTablesOpen?.(e.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-md font-semibold text-ink [&::-webkit-details-marker]:hidden">
        Tables
        <ChevronDown className="h-4 w-4 text-ink-muted group-open:rotate-180 motion-safe:transition-transform" aria-hidden="true" />
      </summary>
      <div className="space-y-4 pt-2">{tableFields}</div>
    </details>
  );

  const parts = { text, page, tables };
  return <div className="@container space-y-5">{ORDER[format].map((part) => parts[part])}</div>;
}
