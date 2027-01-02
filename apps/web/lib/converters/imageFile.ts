import type { ImageFile } from "./document";

/** Decoding takes four bytes a pixel, so a tiny file claiming to be huge can't use up the memory. */
const MAX_PIXELS = 30_000_000;

function jpegSize(data: Buffer): [number, number] | null {
  for (let at = 2; at + 9 < data.length; ) {
    if (data[at] !== 0xff) return null;
    const marker = data[at + 1]!;
    if (marker === 0xff) {
      at++;
      continue;
    }
    // The frame headers, which hold the size.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [data.readUInt16BE(at + 7), data.readUInt16BE(at + 5)];
    at += 2 + data.readUInt16BE(at + 2);
  }
  return null;
}

/** Goes by what is in the file, whatever it is called. Null when it isn't a usable PNG or JPEG. */
export function readImageFile(bytes: Uint8Array): ImageFile | null {
  const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const png = data.length > 33 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const size = png ? ([data.readUInt32BE(16), data.readUInt32BE(20)] as const) : data[0] === 0xff && data[1] === 0xd8 ? jpegSize(data) : null;
  if (!size || size[0] < 1 || size[1] < 1 || size[0] * size[1] > MAX_PIXELS) return null;
  return { data: bytes, format: png ? "png" : "jpg", width: size[0], height: size[1] };
}
