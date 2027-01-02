import { readPicture } from "@/components/preview/images";
import type { Picture } from "@/lib/preview/store";
import { MAX_UPLOAD_BYTES } from "@/lib/uploadLimits";

/** What the server takes for one file; see readExtras.ts. */
export const MAX_PICTURES = 60;
const MAX_TOTAL_PIXELS = 75_000_000;

/** Goes by the name when the browser doesn't know the type, as with HEIC in some. */
export const isPicture = (file: File) => file.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf]|svg|tiff?)$/i.test(file.name);

/** Each try is smaller, so a few photos stay sharp and many still fit. */
const SMALLER = [
  { side: 1300, quality: 0.78 },
  { side: 1000, quality: 0.74 },
  { side: 800, quality: 0.68 },
  { side: 600, quality: 0.6 },
];
const sizeOf = (pictures: Picture[]) => pictures.reduce((sum, p) => sum + p.bytes.byteLength, 0);
const pixelsOf = (pictures: Picture[]) => pictures.reduce((sum, p) => sum + p.width! * p.height!, 0);
export const picturesFit = (pictures: Picture[]) => sizeOf(pictures) <= MAX_UPLOAD_BYTES && pixelsOf(pictures) <= MAX_TOTAL_PIXELS;

const nameFor = (name: string, mime: string) => `${name.replace(/\.[^.]+$/, "") || "Picture"}.${mime === "image/png" ? "png" : "jpg"}`;

/** Opens pictures one at a time, since a phone's photos take a lot of memory. `failed` names those the browser can't show. */
export async function openPictures(files: File[]): Promise<{ pictures: Picture[]; failed: string[] }> {
  const pictures: Picture[] = [];
  const failed: string[] = [];
  for (const file of files) {
    try {
      const asset = await readPicture(file, file.name);
      pictures.push({ ...asset, name: nameFor(file.name, asset.mime), id: crypto.randomUUID() });
    } catch (err) {
      console.error("Opening a picture failed", err);
      failed.push(file.name);
    }
  }
  return { pictures, failed };
}

/** Makes the larger pictures smaller until all of them can be sent at once. */
export async function fitPictures(pictures: Picture[]): Promise<Picture[]> {
  let fitted = pictures;
  for (const { side, quality } of SMALLER) {
    if (picturesFit(fitted)) break;
    const share = { bytes: MAX_UPLOAD_BYTES / fitted.length, pixels: MAX_TOTAL_PIXELS / fitted.length };
    const next: Picture[] = [];
    for (const picture of fitted) {
      const large = picture.bytes.byteLength > share.bytes || picture.width! * picture.height! > share.pixels;
      const smaller = large ? await readPicture(new Blob([picture.bytes], { type: picture.mime }), picture.name, side, quality) : picture;
      next.push(smaller.bytes.byteLength < picture.bytes.byteLength ? { ...smaller, name: nameFor(picture.name, smaller.mime), id: picture.id } : picture);
    }
    fitted = next;
  }
  return fitted;
}
