import { Caladea, Carlito, EB_Garamond, Hanken_Grotesk, Inconsolata, Open_Sans, Questrial } from "next/font/google";
import { FONTS, type FontKey } from "@/lib/converters/style";

/**
 * Microsoft's fonts come with Office and can't be sent to a browser, so these
 * free ones stand in where the real one isn't installed. Carlito and Caladea
 * are as wide, letter for letter, as Calibri and Cambria. Files always name the
 * real font. None is downloaded until something on screen uses it.
 */
const aptos = Hanken_Grotesk({ subsets: ["latin"], style: ["normal", "italic"], preload: false });
const calibri = Carlito({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], preload: false });
const cambria = Caladea({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], preload: false });
const garamond = EB_Garamond({ subsets: ["latin"], style: ["normal", "italic"], preload: false });
const gothic = Questrial({ subsets: ["latin"], weight: "400", preload: false });
const consolas = Inconsolata({ subsets: ["latin"], preload: false });
const segoe = Open_Sans({ subsets: ["latin"], style: ["normal", "italic"], preload: false });

const STAND_INS: Partial<Record<FontKey, string>> = {
  aptos: aptos.style.fontFamily,
  aptosDisplay: aptos.style.fontFamily,
  aptosNarrow: `'Arial Narrow', ${aptos.style.fontFamily}`,
  calibri: calibri.style.fontFamily,
  cambria: cambria.style.fontFamily,
  garamond: garamond.style.fontFamily,
  centuryGothic: gothic.style.fontFamily,
  consolas: consolas.style.fontFamily,
  segoe: segoe.style.fontFamily,
};

/** The font as shown on this screen: the real one if it is installed, or what stands in for it. */
export function screenFont(key: FontKey): string {
  const { family, css } = FONTS[key];
  // Single quotes, since this also goes inside style attributes.
  return STAND_INS[key] ? `'${family}', ${STAND_INS[key]}, sans-serif`.replace(/"/g, "'") : css;
}
