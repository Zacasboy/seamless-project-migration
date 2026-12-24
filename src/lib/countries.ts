// Países para onde a loja pode entregar. Quais estão abertos, os portes, a taxa de IVA e o limite por
// encomenda vêm da tabela shipping_countries: aqui só está o que o formulário precisa de saber.

type Country = {
  name: string;
  /** Indicativo telefónico. */
  dial: string;
  /** Código postal como se escreve no país. */
  postal: RegExp;
  example: string;
  /** Códigos postais fora do território do IVA da União (ex.: Canárias): não entregamos lá. */
  excluded?: RegExp;
};

export const COUNTRIES = {
  PT: { name: "Portugal", dial: "+351", postal: /^\d{4}-\d{3}$/, example: "0000-000" },
  DE: {
    name: "Alemanha",
    dial: "+49",
    postal: /^\d{5}$/,
    example: "10115",
    excluded: /^(27498|78266)$/, // Helgoland e Büsingen
  },
  AT: { name: "Áustria", dial: "+43", postal: /^\d{4}$/, example: "1010" },
  BE: { name: "Bélgica", dial: "+32", postal: /^\d{4}$/, example: "1000" },
  BG: { name: "Bulgária", dial: "+359", postal: /^\d{4}$/, example: "1000" },
  CY: { name: "Chipre", dial: "+357", postal: /^\d{4}$/, example: "1010" },
  HR: { name: "Croácia", dial: "+385", postal: /^\d{5}$/, example: "10000" },
  DK: {
    name: "Dinamarca",
    dial: "+45",
    postal: /^\d{4}$/,
    example: "1050",
    excluded: /^39\d{2}$/, // Gronelândia
  },
  SK: { name: "Eslováquia", dial: "+421", postal: /^\d{3} ?\d{2}$/, example: "811 01" },
  SI: { name: "Eslovénia", dial: "+386", postal: /^\d{4}$/, example: "1000" },
  ES: {
    name: "Espanha",
    dial: "+34",
    postal: /^\d{5}$/,
    example: "28001",
    excluded: /^(35|38|51|52)/, // Canárias, Ceuta e Melilha
  },
  EE: { name: "Estónia", dial: "+372", postal: /^\d{5}$/, example: "10111" },
  FI: {
    name: "Finlândia",
    dial: "+358",
    postal: /^\d{5}$/,
    example: "00100",
    excluded: /^22/, // Åland
  },
  FR: {
    name: "França",
    dial: "+33",
    postal: /^\d{5}$/,
    example: "75001",
    excluded: /^9[78]/, // ultramar
  },
  GR: {
    name: "Grécia",
    dial: "+30",
    postal: /^\d{3} ?\d{2}$/,
    example: "105 57",
    excluded: /^630 ?8[67]$/, // Monte Atos
  },
  HU: { name: "Hungria", dial: "+36", postal: /^\d{4}$/, example: "1011" },
  IE: { name: "Irlanda", dial: "+353", postal: /^[A-Z]\d[\dW] ?[A-Z\d]{4}$/i, example: "D02 AF30" },
  IT: {
    name: "Itália",
    dial: "+39",
    postal: /^\d{5}$/,
    example: "00118",
    excluded: /^(23041|22061)$/, // Livigno e Campione d'Italia
  },
  LV: { name: "Letónia", dial: "+371", postal: /^(LV-)?\d{4}$/i, example: "LV-1010" },
  LT: { name: "Lituânia", dial: "+370", postal: /^(LT-)?\d{5}$/i, example: "LT-01100" },
  LU: { name: "Luxemburgo", dial: "+352", postal: /^(L-)?\d{4}$/i, example: "1111" },
  MT: { name: "Malta", dial: "+356", postal: /^[A-Z]{3} ?\d{4}$/i, example: "VLT 1117" },
  NL: { name: "Países Baixos", dial: "+31", postal: /^\d{4} ?[A-Z]{2}$/i, example: "1012 AB" },
  PL: { name: "Polónia", dial: "+48", postal: /^\d{2}-\d{3}$/, example: "00-001" },
  CZ: { name: "Chéquia", dial: "+420", postal: /^\d{3} ?\d{2}$/, example: "110 00" },
  RO: { name: "Roménia", dial: "+40", postal: /^\d{6}$/, example: "010011" },
  SE: { name: "Suécia", dial: "+46", postal: /^\d{3} ?\d{2}$/, example: "111 20" },
  US: {
    name: "Estados Unidos",
    dial: "+1",
    postal: /^\d{5}(-\d{4})?$/,
    example: "10001",
    excluded: /^(00[6-9]|969)/, // Porto Rico, Ilhas Virgens e Guam
  },
  BR: { name: "Brasil", dial: "+55", postal: /^\d{5}-?\d{3}$/, example: "01310-100" },
} satisfies Record<string, Country>;

export type CountryCode = keyof typeof COUNTRIES;
export const HOME_COUNTRY: CountryCode = "PT";
export const COUNTRY_CODES = Object.keys(COUNTRIES) as [CountryCode, ...CountryCode[]];

/** Países fora da União Europeia: sem IVA português, com direitos de importação pagos à entrega. */
export const OUTSIDE_EU: readonly CountryCode[] = ["US", "BR"];
export const outsideEu = (code: CountryCode) => OUTSIDE_EU.includes(code);

/** Estados dos EUA onde entregamos (os 50 e Washington D.C.; sem territórios nem moradas militares). */
export const US_STATES = {
  AL: "Alabama",
  AK: "Alasca",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "Califórnia",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "Distrito de Colúmbia",
  FL: "Flórida",
  GA: "Geórgia",
  HI: "Havai",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Luisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississípi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebrasca",
  NV: "Nevada",
  NH: "Nova Hampshire",
  NJ: "Nova Jérsia",
  NM: "Novo México",
  NY: "Nova Iorque",
  NC: "Carolina do Norte",
  ND: "Dacota do Norte",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pensilvânia",
  RI: "Rhode Island",
  SC: "Carolina do Sul",
  SD: "Dacota do Sul",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virgínia",
  WA: "Washington",
  WV: "Virgínia Ocidental",
  WI: "Wisconsin",
  WY: "Wyoming",
} as const;
export const isUsState = (v: unknown): v is keyof typeof US_STATES =>
  typeof v === "string" && Object.hasOwn(US_STATES, v);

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
