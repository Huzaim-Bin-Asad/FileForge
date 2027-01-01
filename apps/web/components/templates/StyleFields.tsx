"use client";

import { useId, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import HexField from "@/components/settings/HexField";
import Segmented from "@/components/ui/Segmented";
import { FONTS, MAX_FONT_SIZE, MIN_FONT_SIZE, STYLE_FIELDS, fontsFor, type OutputStyle, type StyledFormat } from "@/lib/converters/style";

/** #abc to #aabbcc, which is the only form a color input and the converters take. */
const sixDigits = (hex: string) => (hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex).toLowerCase();

export function SelectField({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 w-full appearance-none rounded-lg border border-line-strong bg-surface-elevated pr-10 pl-3 text-base text-ink focus:outline-2 focus:outline-offset-0 focus:outline-ember-deep"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
      </div>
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
        <input
          type="color"
          aria-label={`${label} picker`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-11 shrink-0 cursor-pointer rounded-lg border border-line-strong bg-surface-elevated p-1"
        />
        <HexField label={`${label} hex code`} value={value} onChange={(hex) => onChange(sixDigits(hex))} />
      </div>
    </div>
  );
}

function CheckField({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-[15px] text-ink">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-ember-deep" />
      <span>
        {label}
        {hint ? <span className="block text-sm text-ink-muted">{hint}</span> : null}
      </span>
    </label>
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

/** The controls for whatever this format can show. */
export default function StyleFields({ format, style, onChange }: { format: StyledFormat; style: OutputStyle; onChange: (style: OutputStyle) => void }) {
  const has = (field: keyof OutputStyle) => STYLE_FIELDS[format].has(field);
  const set = <K extends keyof OutputStyle>(key: K) => (value: OutputStyle[K]) => onChange({ ...style, [key]: value });
  const sizes = Array.from({ length: MAX_FONT_SIZE - MIN_FONT_SIZE + 1 }, (_, i) => MIN_FONT_SIZE + i);

  return (
    <div className="space-y-5">
      <Group title="Text">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Font"
            value={style.font}
            onChange={(font) => set("font")(font as OutputStyle["font"])}
            options={fontsFor(format).map((key) => option(key, format === "pdf" && key === "arial" ? "Helvetica" : FONTS[key].label))}
          />
          {has("fontSize") ? (
            <SelectField
              label="Text size"
              value={String(style.fontSize)}
              onChange={(size) => set("fontSize")(Number(size))}
              options={sizes.map((size) => option(String(size), `${size} pt`))}
            />
          ) : null}
          <ColorField label="Headings" value={style.headingColor} onChange={set("headingColor")} />
          <ColorField label="Text" value={style.textColor} onChange={set("textColor")} />
          {has("background") ? <ColorField label="Background" value={style.background} onChange={set("background")} /> : null}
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

      <Group title="Tables">
        <div>
          <CheckField
            label="First row is the header"
            hint="Turn this off if your tables start straight with data."
            checked={style.firstRowHeader}
            onChange={set("firstRowHeader")}
          />
          <CheckField label="Striped rows" checked={style.banded} onChange={set("banded")} />
          {has("freezeHeader") ? <CheckField label="Keep the header in view when scrolling" checked={style.freezeHeader} onChange={set("freezeHeader")} /> : null}
          {has("filters") ? <CheckField label="Add filter buttons to the header" checked={style.filters} onChange={set("filters")} /> : null}
        </div>
        <ChoiceField
          label="Borders"
          value={style.borders}
          onChange={set("borders")}
          options={[option("all", "All"), option("rows", "Rows"), option("none", "None")]}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField label="Header fill" value={style.headerFill} onChange={set("headerFill")} />
          <ColorField label="Header text" value={style.headerText} onChange={set("headerText")} />
          {style.banded ? <ColorField label="Stripes" value={style.bandFill} onChange={set("bandFill")} /> : null}
          {style.borders !== "none" ? <ColorField label="Border color" value={style.borderColor} onChange={set("borderColor")} /> : null}
        </div>
      </Group>

      {has("margins") || has("width") ? (
        <Group title="Page">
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
          {has("pageNumbers") ? <CheckField label="Page numbers" checked={style.pageNumbers} onChange={set("pageNumbers")} /> : null}
        </Group>
      ) : null}
    </div>
  );
}
