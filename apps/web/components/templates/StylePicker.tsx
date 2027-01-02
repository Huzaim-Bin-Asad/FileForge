"use client";

import { useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import StyleCustomizer from "@/components/templates/StyleCustomizer";
import StyleThumb from "@/components/templates/StyleThumb";
import { styleTiles } from "@/components/templates/styleTiles";
import type { StyleChoice } from "@/components/templates/useStyleChoice";
import Button, { ButtonLink } from "@/components/ui/Button";
import { isStyledFormat } from "@/lib/converters/style";
import type { Template } from "@/lib/templates";
import { FORMAT_NAMES } from "@/lib/tools";
import { cn } from "@/lib/utils";

const MAX_SHOWN = 6;

/** How the converted file should look: plain, ready-made, or the person's own. */
export default function StylePicker({
  format,
  choice,
  onChange,
  templates,
  signedIn,
  disabled,
  returnTo,
  beforeLeaving,
  shownIn,
}: {
  /** The output's extension. */
  format: string;
  choice: StyleChoice;
  onChange: (choice: StyleChoice) => void;
  templates: Template[];
  signedIn: boolean;
  disabled?: boolean;
  /** Where logging in leads back to, when the file will still be there. */
  returnTo?: string;
  beforeLeaving?: () => void;
  /** The document on screen that shows each change. Without one, a sample does. */
  shownIn?: { hasTables: boolean };
}) {
  const name = useId();
  const pathname = usePathname();
  const [open, setOpen] = useState<"edit" | "login" | null>(null);
  const customize = useRef<HTMLDivElement>(null);
  const [showAll, setShowAll] = useState(false);

  if (!isStyledFormat(format)) {
    return <p className="text-sm text-ink-muted">{FORMAT_NAMES[format]} files hold plain text, so there’s no style to choose.</p>;
  }

  const { ready, mine, selected } = styleTiles(format, choice, templates);
  const shown = showAll ? mine : mine.filter((tile, i) => i < MAX_SHOWN || tile.key === selected.key);

  function close() {
    setOpen(null);
    window.setTimeout(() => customize.current?.querySelector("button")?.focus());
  }

  if (open === "edit" && signedIn) {
    return <StyleCustomizer key={format} format={format} choice={choice} start={selected.style} onChange={onChange} onClose={close} shownIn={shownIn} disabled={disabled} />;
  }

  return (
    <div>
      <fieldset disabled={disabled}>
        <legend className="mb-2.5 text-sm font-medium text-ink">Style</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(6.75rem,1fr))]">
          {[...ready, ...shown].map((tile) => {
            const active = tile.key === selected.key;
            return (
              <label
                key={tile.key}
                title={tile.name}
                className={cn(
                  "min-w-0 cursor-pointer rounded-lg border p-1.5 text-sm font-medium text-ink transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ember-deep has-disabled:cursor-not-allowed",
                  active ? "border-ember-deep bg-ember-soft ring-1 ring-ember-deep" : "border-line-strong bg-surface-elevated hover:bg-hover"
                )}
              >
                <input type="radio" name={name} value={tile.key} checked={active} onChange={() => onChange(tile.choice)} className="sr-only" />
                <StyleThumb style={tile.style} format={format} />
                <span className="mt-1.5 block truncate px-0.5">{tile.name}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div ref={customize} className="mt-2 flex flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled}
          aria-expanded={open === "login"}
          onClick={() => setOpen(signedIn ? "edit" : open ? null : "login")}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Customize
        </Button>
        {mine.length > shown.length ? (
          <Button variant="ghost" size="sm" onClick={() => setShowAll(true)}>
            Show all {mine.length} of your templates
          </Button>
        ) : null}
      </div>

      {open === "login" ? (
        <section aria-label="Log in to customize" className="mt-2 rounded-lg border border-line bg-surface p-4 text-sm">
          <p role="status" className="text-ink">
            <span className="font-semibold">Log in to customize.</span> Change fonts, colors and layout, and save them as templates. The ready-made styles
            work without an account. {returnTo ? "Your changes will be here when you’re back." : "You’ll need to choose your file again after logging in."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {/* A signed-in visit to "/" lands on the dashboard, so go where the converter is. */}
            <ButtonLink size="sm" onClick={beforeLeaving} href={`/login?next=${encodeURIComponent(returnTo ?? (pathname === "/" ? "/convert" : pathname))}`}>
              Log in
            </ButtonLink>
            <ButtonLink size="sm" onClick={beforeLeaving} href="/signup" variant="secondary">
              Create an account
            </ButtonLink>
          </div>
        </section>
      ) : null}
    </div>
  );
}
