import type { StyleChoice } from "@/components/templates/useStyleChoice";
import { STYLE_PRESETS, getPresetStyle, type OutputStyle, type StyledFormat } from "@/lib/converters/style";
import type { Template } from "@/lib/templates";

export interface StyleTile {
  key: string;
  name: string;
  /** Null for plain output. */
  style: OutputStyle | null;
  choice: StyleChoice;
}

const keyOf = (choice: StyleChoice) =>
  choice.kind === "plain" ? "plain" : choice.kind === "preset" ? `preset-${choice.key}` : `custom-${choice.id ?? "unsaved"}`;

export const templateChoice = (t: Template): StyleChoice => ({ kind: "custom", id: t.id, name: t.name, format: t.format, style: t.style });

/** Every style on offer for a format, and which one is chosen. */
export function styleTiles(format: StyledFormat, choice: StyleChoice, templates: Template[]) {
  const ready: StyleTile[] = [
    { key: "plain", name: "Plain", style: null, choice: { kind: "plain" } },
    ...STYLE_PRESETS.map((p): StyleTile => ({
      key: `preset-${p.key}`,
      name: p.name,
      style: getPresetStyle(p.key, format),
      choice: { kind: "preset", key: p.key },
    })),
  ];
  const mine = templates
    .filter((t) => t.format === format)
    .map((t): StyleTile => ({ key: keyOf(templateChoice(t)), name: t.name, style: t.style, choice: templateChoice(t) }));
  const current = keyOf(choice);
  // Just customized, or just saved and not in the server's list yet.
  if (choice.kind === "custom" && !mine.some((tile) => tile.key === current)) {
    mine.unshift({ key: current, name: choice.name ?? "Customized", style: choice.style, choice });
  }
  const selected = [...ready, ...mine].find((tile) => tile.key === current) ?? ready[0]!;
  return { ready, mine, selected };
}
