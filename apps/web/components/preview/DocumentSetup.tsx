"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, FilePlus2, ImagePlus, X } from "lucide-react";
import type { LoadedAsset } from "@/components/preview/images";
import Button from "@/components/ui/Button";
import Checkbox from "@/components/ui/Checkbox";
import Input, { PasswordInput } from "@/components/ui/Input";
import Segmented from "@/components/ui/Segmented";
import { NUMBER_PLACES, extrasFor, type Extras } from "@/lib/converters/extras";
import { cn } from "@/lib/utils";

const PLACE_NAMES = { none: "Off", left: "Left", center: "Middle", right: "Right" };

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-3 border-t border-line pt-4 first:border-t-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <p aria-hidden="true" className="text-sm font-semibold text-ink">
        {title}
      </p>
      {children}
    </fieldset>
  );
}

/** What goes around the document: a cover, what repeats on each page, and how the file opens. */
export default function DocumentSetup({
  format,
  extras,
  defaultNumbers,
  title,
  assets,
  onChange,
  addLogo,
  addPdfs,
}: {
  format: string;
  extras: Extras;
  /** Where the chosen style puts page numbers. */
  defaultNumbers: (typeof NUMBER_PLACES)[number];
  /** A first guess for the cover. */
  title: string;
  assets: ReadonlyMap<string, LoadedAsset>;
  onChange: (change: Partial<Extras>) => void;
  addLogo: (file: File) => Promise<void>;
  addPdfs: (files: File[]) => Promise<void>;
}) {
  const has = (extra: keyof Extras) => extrasFor(format).has(extra);
  const { cover, logo, attachments = [] } = extras;
  const [lastCover, setLastCover] = useState(cover);
  const logoFile = useRef<HTMLInputElement>(null);
  const pdfFiles = useRef<HTMLInputElement>(null);
  const page = format === "pptx" ? "slide" : "page";
  const edge = ["header", "footer", "logo", "pageNumbers"] as const;
  const setCover = (change: Partial<NonNullable<Extras["cover"]>>) => onChange({ cover: { ...cover!, ...change } });
  function moveTo(from: number, to: number) {
    const next = [...attachments];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange({ attachments: next });
  }

  return (
    <div className="space-y-5">
      <Group title="At the start">
        <Checkbox
          label={`Cover ${page}`}
          checked={!!cover}
          onChange={(on) => {
            if (cover) setLastCover(cover);
            onChange({ cover: on ? (lastCover ?? { title, subtitle: "", author: "", date: new Date().toLocaleDateString(undefined, { dateStyle: "long" }) }) : undefined });
          }}
        />
        {cover ? (
          <div className="space-y-3">
            <Input label="Title" value={cover.title} maxLength={300} onChange={(e) => setCover({ title: e.target.value })} />
            <Input label="Subtitle" value={cover.subtitle} maxLength={300} onChange={(e) => setCover({ subtitle: e.target.value })} />
            <Input label="Author" value={cover.author} maxLength={200} onChange={(e) => setCover({ author: e.target.value })} />
            <Input label="Date" value={cover.date} maxLength={100} onChange={(e) => setCover({ date: e.target.value })} />
          </div>
        ) : null}
        {has("contents") ? <Checkbox label="Contents, with links to each heading" checked={!!extras.contents} onChange={(contents) => onChange({ contents })} /> : null}
      </Group>

      {edge.some(has) ? (
        <Group title={`On every ${page}`}>
          {has("header") ? <Input label="Header" value={extras.header ?? ""} maxLength={200} onChange={(e) => onChange({ header: e.target.value })} /> : null}
          {has("footer") ? <Input label="Footer" value={extras.footer ?? ""} maxLength={200} onChange={(e) => onChange({ footer: e.target.value })} /> : null}
          {has("pageNumbers") ? (
            <div>
              <p aria-hidden="true" className="mb-1.5 text-sm font-medium text-ink">
                {format === "pptx" ? "Slide numbers" : "Page numbers"}
              </p>
              <Segmented
                label={format === "pptx" ? "Slide numbers" : "Page numbers"}
                value={extras.pageNumbers ?? defaultNumbers}
                options={NUMBER_PLACES.map((value) => ({ value, label: PLACE_NAMES[value] }))}
                onChange={(pageNumbers) => onChange({ pageNumbers })}
                className="[&_label]:px-1"
              />
            </div>
          ) : null}
          {has("logo") ? (
            <div className="flex items-center gap-3">
              {logo && assets.get(logo) ? (
                // eslint-disable-next-line @next/next/no-img-element -- it only exists in this browser
                <img src={assets.get(logo)!.url} alt="Your logo" className="h-10 w-20 rounded-md border border-line bg-white object-contain p-1" />
              ) : null}
              <Button variant="secondary" size="sm" aria-label={logo ? "Change logo" : undefined} onClick={() => logoFile.current?.click()}>
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                {logo ? "Change" : "Add a logo"}
              </Button>
              {logo ? (
                <Button variant="ghost" size="sm" onClick={() => onChange({ logo: undefined })}>
                  Remove
                </Button>
              ) : null}
              <input
                ref={logoFile}
                type="file"
                accept="image/*"
                hidden
                aria-label="Choose a logo"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void addLogo(file);
                }}
              />
            </div>
          ) : null}
        </Group>
      ) : null}

      {has("landscape") || has("watermark") ? (
        <Group title="Page">
          {has("landscape") ? <Checkbox label="Landscape pages" checked={!!extras.landscape} onChange={(landscape) => onChange({ landscape })} /> : null}
          {has("watermark") ? <Input label="Watermark" value={extras.watermark ?? ""} maxLength={60} placeholder="Draft" hint="Large, pale text across every page." onChange={(e) => onChange({ watermark: e.target.value })} /> : null}
        </Group>
      ) : null}

      {has("attachments") ? (
        <Group title="At the end">
          {attachments.length ? (
            <ol className="space-y-1">
              {attachments.map((id, i) => {
                const name = assets.get(id)?.name ?? "A PDF that is no longer in your browser";
                return (
                  <li key={id} className="flex items-center gap-0.5 rounded-lg border border-line py-0.5 pr-0.5 pl-3 text-sm text-ink">
                    <span className="min-w-0 flex-1 truncate" title={name}>
                      {name}
                    </span>
                    {(
                      [
                        [`Move ${name} up`, ArrowUp, () => moveTo(i, i - 1), i === 0],
                        [`Move ${name} down`, ArrowDown, () => moveTo(i, i + 1), i === attachments.length - 1],
                        [`Remove ${name}`, X, () => onChange({ attachments: attachments.filter((a) => a !== id) }), false],
                      ] as const
                    ).map(([label, Icon, onClick, disabled]) => (
                      <button key={label} type="button" aria-label={label} disabled={disabled} onClick={onClick} className={cn("grid h-9 w-8 place-items-center rounded-md text-ink-muted enabled:hover:bg-hover enabled:hover:text-ink disabled:opacity-35")}>
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ))}
                  </li>
                );
              })}
            </ol>
          ) : null}
          <Button variant="secondary" size="sm" onClick={() => pdfFiles.current?.click()}>
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            Add pages from a PDF
          </Button>
          <input
            ref={pdfFiles}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            hidden
            aria-label="Choose PDFs to add"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length) void addPdfs(files);
            }}
          />
        </Group>
      ) : null}

      {has("password") ? (
        <Group title="Protection">
          <PasswordInput
            label="Password to open the PDF"
            value={extras.password ?? ""}
            maxLength={100}
            autoComplete="new-password"
            hint="We don’t keep it, so it can’t be recovered. Type it again if you reload this page."
            onChange={(e) => onChange({ password: e.target.value || undefined })}
          />
        </Group>
      ) : null}
    </div>
  );
}
