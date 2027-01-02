import "server-only";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { templates } from "@/lib/db/schema";
import { CONVERSION_PAIRS, normalizeExtension } from "@/lib/converters/catalog";
import { getPresetStyle, isStyledFormat, type OutputStyle, type StyledFormat } from "@/lib/converters/style";
import { styleSchema } from "@/lib/converters/styleSchema";

export const MAX_TEMPLATES = 100;
export const CUSTOM_STYLE_LOGIN = "Log in to use a style you’ve customized.";

export const templateName = z
  .string()
  .trim()
  .min(1, "Give the template a name.")
  .max(60, "Keep the name under 60 characters.");

/** A saved template as the browser gets it. */
export interface Template {
  id: string;
  name: string;
  format: StyledFormat;
  style: OutputStyle;
}

export function listTemplates(userId: string): Promise<Template[]> {
  return db
    .select({ id: templates.id, name: templates.name, format: templates.format, style: templates.style })
    .from(templates)
    .where(eq(templates.userId, userId))
    .orderBy(desc(templates.createdAt));
}

/** For pages where converting matters more: without the list, people can still convert. */
export async function listTemplatesOrNone(userId: string): Promise<Template[]> {
  try {
    return await listTemplates(userId);
  } catch (err) {
    console.error("Loading templates failed", err);
    return [];
  }
}

type StyleChoice =
  | { ok: true; style: OutputStyle | null; custom: boolean }
  | { ok: false; error: string };

/** Reads the style sent with a conversion: a ready-made one by name, or a full set of settings as JSON. */
export function parseStyleChoice(
  preset: FormDataEntryValue | null,
  custom: FormDataEntryValue | null,
  conversionType: string,
  filename: string
): StyleChoice {
  if (!preset && !custom) return { ok: true, style: null, custom: false };
  const from = normalizeExtension(filename.match(/\.([^.]+)$/)?.[1] ?? "");
  const to = CONVERSION_PAIRS.find((pair) => pair.type === conversionType)?.extensions.find((ext) => ext !== from);
  // Text and Markdown have no styling, and an unknown type gets its own error later.
  if (!isStyledFormat(to)) return { ok: true, style: null, custom: false };

  if (custom) {
    let json: unknown = null;
    try {
      json = JSON.parse(String(custom));
    } catch {
      // Falls through to the error below.
    }
    const parsed = styleSchema.safeParse(json);
    return parsed.success
      ? { ok: true, style: parsed.data, custom: true }
      : { ok: false, error: "That style has a setting we don’t recognize. Open it, check it, and try again." };
  }
  const style = getPresetStyle(String(preset), to);
  return style ? { ok: true, style, custom: false } : { ok: false, error: "That style doesn’t exist." };
}
