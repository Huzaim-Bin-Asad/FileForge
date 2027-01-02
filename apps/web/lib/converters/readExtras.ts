import { z } from "zod";
import type { ImageFile } from "./document";
import { ConversionError } from "./errors";
import { type Extra, type Extras, NUMBER_PLACES, type ReadyExtras, extrasFor } from "./extras";
import { readImageFile } from "./imageFile";
import { stripXmlIllegalChars } from "./pdf";

const line = (max: number) => z.string().max(max).transform((text) => stripXmlIllegalChars(text).replace(/\s+/g, " ").trim());
const id = z.string().min(1).max(100);

const extrasSchema: z.ZodType<Extras> = z.object({
  cover: z.object({ title: line(300), subtitle: line(300), author: line(200), date: line(100) }).optional(),
  contents: z.boolean().optional(),
  header: line(200).optional(),
  footer: line(200).optional(),
  logo: id.optional(),
  watermark: line(60).optional(),
  landscape: z.boolean().optional(),
  pageNumbers: z.enum(NUMBER_PLACES).optional(),
  attachments: z.array(id).max(20).optional(),
  // A PDF password can be at most 127 bytes.
  password: z.string().max(127).refine((text) => Buffer.byteLength(text) <= 127).optional(),
});

const MAX_IMAGES = 60;
/** All of them together, since each is unpacked in memory. */
const MAX_TOTAL_PIXELS = 80_000_000;

/** Pictures sent with a conversion. Each is a file named by its id. */
export async function readImages(files: unknown[]): Promise<Map<string, ImageFile>> {
  if (files.length > MAX_IMAGES) throw new ConversionError(`You can add up to ${MAX_IMAGES} pictures to one file.`, 400);
  const images = new Map<string, ImageFile>();
  let pixels = 0;
  for (const file of files) {
    const image = file instanceof File ? readImageFile(new Uint8Array(await file.arrayBuffer())) : null;
    if (!image) throw new ConversionError("We couldn’t read one of your pictures. Use a PNG or JPEG.", 400);
    pixels += image.width * image.height;
    if (pixels > MAX_TOTAL_PIXELS) throw new ConversionError("Those pictures are too large together. Remove some or use smaller ones.", 413);
    images.set((file as File).name, image);
  }
  return images;
}

/** Checks the page setup that came with a conversion and looks up what it points to. */
export async function readExtras(raw: unknown, format: string, images: ReadonlyMap<string, ImageFile>, files: unknown[]): Promise<ReadyExtras | null> {
  if (raw === null) return null;
  let parsed: Extras;
  try {
    parsed = extrasSchema.parse(JSON.parse(String(raw)));
  } catch {
    throw new ConversionError("We couldn’t read your document settings. Check them and try again.", 400);
  }
  const allowed = extrasFor(format);
  const { logo, attachments, ...rest } = Object.fromEntries(Object.entries(parsed).filter(([key]) => allowed.has(key as Extra))) as Extras;
  const ready: ReadyExtras = rest;
  if (logo) {
    ready.logo = images.get(logo);
    if (!ready.logo) throw new ConversionError("Your logo didn’t reach us. Remove it, add it again and retry.", 400);
  }
  if (attachments?.length) {
    const sent = new Map(files.flatMap((file) => (file instanceof File ? [[file.name, file] as const] : [])));
    ready.attachments = await Promise.all(
      attachments.map(async (name) => {
        const file = sent.get(name);
        if (!file) throw new ConversionError("An attached PDF didn’t reach us. Remove it, add it again and retry.", 400);
        return new Uint8Array(await file.arrayBuffer());
      })
    );
  }
  return ready;
}
