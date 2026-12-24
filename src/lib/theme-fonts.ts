import barlow800 from "@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2?url";
import garamond400 from "@fontsource/eb-garamond/files/eb-garamond-latin-400-normal.woff2?url";
import hanken400 from "@fontsource/hanken-grotesk/files/hanken-grotesk-latin-400-normal.woff2?url";
import plex400 from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?url";
import plex500 from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2?url";
import inter400 from "@fontsource/inter/files/inter-latin-400-normal.woff2?url";
import type { StoreThemeId } from "@/lib/theme";

/** Os tipos de letra do texto e dos títulos de cada tema, pedidos logo com a página. */
export const THEME_FONTS: Record<StoreThemeId, string[]> = {
  ficha: [plex400, plex500],
  pedra: [garamond400, hanken400],
  "pedra-ficha": [garamond400, plex400],
  editorial: [inter400, barlow800],
};
