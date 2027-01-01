"use client";

import { useState } from "react";
import { isStyledFormat, type OutputStyle, type StyledFormat } from "@/lib/converters/style";

export type StyleChoice =
  | { kind: "plain" }
  | { kind: "preset"; key: string }
  /** `id` and `name` are null for a style that was customized but not saved. */
  | { kind: "custom"; id: string | null; name: string | null; format: StyledFormat; style: OutputStyle };

const PLAIN: StyleChoice = { kind: "plain" };

/**
 * The chosen style for the format being converted to. A ready-made style
 * carries over when the format changes; a custom one belongs to its format.
 */
export function useStyleChoice(format: string | undefined) {
  const [chosen, setChoice] = useState<StyleChoice>(PLAIN);
  const fits = isStyledFormat(format) && (chosen.kind !== "custom" || chosen.format === format);
  return { choice: fits ? chosen : PLAIN, setChoice };
}
