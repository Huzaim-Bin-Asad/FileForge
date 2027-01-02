import { z } from "zod";
import {
  BORDERS,
  FONT_KEYS,
  MARGINS,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  PAGE_SIZES,
  SPACINGS,
  STYLED_FORMATS,
  WIDTHS,
  type FontKey,
  type OutputStyle,
} from "./style";

/** Colors end up inside CSS and XML, so nothing but six hex digits gets through. */
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "Colors need six digits, like #1F3A5F.");

export const styleSchema: z.ZodType<OutputStyle> = z.object({
  font: z.enum(FONT_KEYS as [FontKey, ...FontKey[]]),
  fontSize: z.number().min(MIN_FONT_SIZE).max(MAX_FONT_SIZE),
  textColor: color,
  headingColor: color,
  background: color,
  headerFill: color,
  headerText: color,
  banded: z.boolean(),
  bandFill: color,
  borders: z.enum(BORDERS),
  borderColor: color,
  firstRowHeader: z.boolean(),
  freezeHeader: z.boolean(),
  filters: z.boolean(),
  spacing: z.enum(SPACINGS),
  pageSize: z.enum(PAGE_SIZES),
  margins: z.enum(MARGINS),
  pageNumbers: z.boolean(),
  width: z.enum(WIDTHS),
});

export const formatSchema = z.enum(STYLED_FORMATS);
