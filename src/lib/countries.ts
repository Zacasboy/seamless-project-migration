// Países da União Europeia para onde a loja pode entregar. Quais estão abertos, os portes e a taxa
// de IVA vêm da tabela shipping_countries: aqui só está o que o formulário precisa de saber.

type Country = {
  name: string;
  /** Código postal como se escreve no país. */
  postal: RegExp;
  example: string;
  /** Códigos postais fora do território do IVA da União (ex.: Canárias): não entregamos lá. */
  excluded?: RegExp;
};

export const COUNTRIES = {
  PT: { name: "Portugal", postal: /^\d{4}-\d{3}$/, example: "0000-000" },
  DE: {
    name: "Alemanha",
    postal: /^\d{5}$/,
    example: "10115",
    excluded: /^(27498|78266)$/, // Helgoland e Büsingen
  },
  AT: { name: "Áustria", postal: /^\d{4}$/, example: "1010" },
  BE: { name: "Bélgica", postal: /^\d{4}$/, example: "1000" },
  BG: { name: "Bulgária", postal: /^\d{4}$/, example: "1000" },
  CY: { name: "Chipre", postal: /^\d{4}$/, example: "1010" },
  HR: { name: "Croácia", postal: /^\d{5}$/, example: "10000" },
  DK: {
    name: "Dinamarca",
    postal: /^\d{4}$/,
    example: "1050",
    excluded: /^39\d{2}$/, // Gronelândia
  },
  SK: { name: "Eslováquia", postal: /^\d{3} ?\d{2}$/, example: "811 01" },
  SI: { name: "Eslovénia", postal: /^\d{4}$/, example: "1000" },
  ES: {
    name: "Espanha",
    postal: /^\d{5}$/,
    example: "28001",
    excluded: /^(35|38|51|52)/, // Canárias, Ceuta e Melilha
  },
  EE: { name: "Estónia", postal: /^\d{5}$/, example: "10111" },
  FI: {
    name: "Finlândia",
    postal: /^\d{5}$/,
    example: "00100",
    excluded: /^22/, // Åland
  },
  FR: {
    name: "França",
    postal: /^\d{5}$/,
    example: "75001",
    excluded: /^9[78]/, // ultramar
  },
  GR: {
    name: "Grécia",
    postal: /^\d{3} ?\d{2}$/,
    example: "105 57",
    excluded: /^630 ?8[67]$/, // Monte Atos
  },
  HU: { name: "Hungria", postal: /^\d{4}$/, example: "1011" },
  IE: { name: "Irlanda", postal: /^[A-Z]\d[\dW] ?[A-Z\d]{4}$/i, example: "D02 AF30" },
  IT: {
    name: "Itália",
    postal: /^\d{5}$/,
    example: "00118",
    excluded: /^(23041|22061)$/, // Livigno e Campione d'Italia
  },
  LV: { name: "Letónia", postal: /^(LV-)?\d{4}$/i, example: "LV-1010" },
  LT: { name: "Lituânia", postal: /^(LT-)?\d{5}$/i, example: "LT-01100" },
  LU: { name: "Luxemburgo", postal: /^(L-)?\d{4}$/i, example: "1111" },
  MT: { name: "Malta", postal: /^[A-Z]{3} ?\d{4}$/i, example: "VLT 1117" },
  NL: { name: "Países Baixos", postal: /^\d{4} ?[A-Z]{2}$/i, example: "1012 AB" },
  PL: { name: "Polónia", postal: /^\d{2}-\d{3}$/, example: "00-001" },
  CZ: { name: "Chéquia", postal: /^\d{3} ?\d{2}$/, example: "110 00" },
  RO: { name: "Roménia", postal: /^\d{6}$/, example: "010011" },
  SE: { name: "Suécia", postal: /^\d{3} ?\d{2}$/, example: "111 20" },
} satisfies Record<string, Country>;

export type CountryCode = keyof typeof COUNTRIES;
export const HOME_COUNTRY: CountryCode = "PT";
export const COUNTRY_CODES = Object.keys(COUNTRIES) as [CountryCode, ...CountryCode[]];

export const countryOf = (code: CountryCode): Country => COUNTRIES[code];
export const isCountry = (v: unknown): v is CountryCode =>
  typeof v === "string" && Object.hasOwn(COUNTRIES, v);
export const countryName = (code: string | undefined) =>
  isCountry(code) ? COUNTRIES[code].name : (code ?? COUNTRIES[HOME_COUNTRY].name);

/** País por mostrar numa morada: só quando não é Portugal. */
export const foreignCountry = (code: string | undefined) =>
  code && code !== HOME_COUNTRY ? countryName(code) : null;

/** Erro do código postal nesse país, ou null se serve. */
export function postalCodeError(code: CountryCode, value: string): string | null {
  const c = countryOf(code);
  if (!c.postal.test(value))
    return code === HOME_COUNTRY
      ? "Use o formato 0000-000."
      : `Código postal inválido para ${c.name}. Exemplo: ${c.example}.`;
  return c.excluded?.test(value) ? "Ainda não entregamos nesta zona." : null;
}
