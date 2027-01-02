import type { Asset } from "@/lib/preview/store";

/** An added picture or PDF, ready to show and to send. */
export interface LoadedAsset extends Asset {
  blob: Blob;
  url: string;
}
export const loadAsset = (asset: Asset): LoadedAsset => {
  const blob = new Blob([asset.bytes], { type: asset.mime });
  return { ...asset, blob, url: URL.createObjectURL(blob) };
};

/** Sharp enough for a full page, and small enough to send several. */
export const MAX_SIDE = 1600;
export const LOGO_SIDE = 500;

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The canvas gave no picture"))), type, quality));

function isSeeThrough(context: CanvasRenderingContext2D, width: number, height: number): boolean {
  const { data } = context.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 250) return true;
  return false;
}

/** Draws any picture the browser can open again as a small JPEG, or a PNG if it is see-through. This also drops where a photo was taken. */
export async function readPicture(file: Blob, name: string, maxSide = MAX_SIDE, quality = 0.82): Promise<Asset> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // An SVG without a size of its own has none.
    const [fullWidth, fullHeight] = [image.naturalWidth || 800, image.naturalHeight || 800];
    const scale = Math.min(1, maxSide / Math.max(fullWidth, fullHeight));
    const width = Math.max(1, Math.round(fullWidth * scale));
    const height = Math.max(1, Math.round(fullHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);
    const blob = isSeeThrough(context, width, height) ? await toBlob(canvas, "image/png") : await toBlob(canvas, "image/jpeg", quality);
    return { name, mime: blob.type, bytes: await blob.arrayBuffer(), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
