/** Hue in degrees, the rest from 0 to 1. */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

/** #abc to #aabbcc, in lowercase. */
export const sixDigits = (hex: string) => (hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex).toLowerCase();

export function hexToHsv(hex: string): Hsv {
  const n = parseInt(sixDigits(hex).slice(1, 7), 16) || 0;
  const [r, g, b] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const;
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  const h = !range ? 0 : max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return { h: h * 60, s: max ? range / max : 0, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    const value = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, "0");
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
}
