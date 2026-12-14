// Paletas de combinação de cores para conjuntos (guias de cores enviados a 14/12/2026:
// "Combinações de cores atemporais", "20+ color combination outfit ideas",
// rolos de tecido "Navy + Camel / Chocolate + Cream…" e "5 viral color combinations").

export type Family =
  | "preto"
  | "branco"
  | "creme"
  | "bege"
  | "camel"
  | "taupe"
  | "castanho"
  | "chocolate"
  | "cinzento"
  | "carvao"
  | "azul-marinho"
  | "azul"
  | "azul-claro"
  | "petroleo"
  | "bordeaux"
  | "verde"
  | "oliva"
  | "salvia"
  | "rosa"
  | "lilas"
  | "amarelo"
  | "laranja"
  | "outra";

/** Nome e amostra (hex) de cada família, para pintar bolinhas de cor no painel. */
export const FAMILY_INFO: Record<Family, { label: string; hex: string }> = {
  preto: { label: "Preto", hex: "#141414" },
  branco: { label: "Branco", hex: "#F7F7F5" },
  creme: { label: "Creme", hex: "#F3EBDA" },
  bege: { label: "Bege", hex: "#D8C3A0" },
  camel: { label: "Camel", hex: "#B98A55" },
  taupe: { label: "Taupe", hex: "#A08E7C" },
  castanho: { label: "Castanho", hex: "#6B4A32" },
  chocolate: { label: "Chocolate", hex: "#3E2A1E" },
  cinzento: { label: "Cinzento", hex: "#9A9A9A" },
  carvao: { label: "Carvão", hex: "#45474A" },
  "azul-marinho": { label: "Azul-marinho", hex: "#1B2A47" },
  azul: { label: "Azul", hex: "#3C6FB0" },
  "azul-claro": { label: "Azul-claro", hex: "#A9C6E6" },
  petroleo: { label: "Petróleo", hex: "#1F5A63" },
  bordeaux: { label: "Bordeaux", hex: "#5E1F28" },
  verde: { label: "Verde", hex: "#2F4A33" },
  oliva: { label: "Verde-oliva", hex: "#5B6338" },
  salvia: { label: "Verde-sálvia", hex: "#A3B09A" },
  rosa: { label: "Rosa", hex: "#E7B9B9" },
  lilas: { label: "Lilás", hex: "#B9A2D3" },
  amarelo: { label: "Mostarda", hex: "#D9A22E" },
  laranja: { label: "Laranja", hex: "#C4562B" },
  outra: { label: "Outra", hex: "#CCCCCC" },
};

// \b do JavaScript não conhece letras acentuadas (sálvia, lilás, café): usamos limites próprios.
const L = "a-zà-ÿ";
const w = (alts: string) => new RegExp(`(?<![${L}])(?:${alts})(?![${L}])`, "i");

// A ordem conta: os tons compostos ("azul claro", "verde-oliva") vêm antes das cores base.
const FAMILY_WORDS: [RegExp, Family][] = [
  [
    w(
      "chocolat|chocolate|coffee|castanho[- ]escuro|dark brown|espresso|caf[eé](?:[- ]expresso)?|mocha|moca",
    ),
    "chocolate",
  ],
  [w("navy|azul[- ]marinho|azul[- ]escuro|dark blue|marinho"), "azul-marinho"],
  [
    w("azul[- ](?:claro|c[eé]u|beb[eé]|sereno|cielo)|light blue|sky blue|baby blue|celeste"),
    "azul-claro",
  ],
  [w("teal|petr[oó]leo|azul[- ]petr[oó]leo|turquesa escuro"), "petroleo"],
  [w("bordeaux|bord[oô]|burgundy|wine|vinho|maroon|grena"), "bordeaux"],
  [w("camel|caramel|caramelo|tan|conhaque|cognac"), "camel"],
  [w("taupe|greige|cinza[- ]acastanhado"), "taupe"],
  [w("cream|creme|marfim|ivory|off[- ]white|branco[- ]sujo|ecru|cru"), "creme"],
  [w("beige|bege|caqui|khaki|areia|sand|damasco|apricot|champanhe|champagne|nude"), "bege"],
  [w("brown|castanho|marrom"), "castanho"],
  [
    w(
      "charcoal|carv[aã]o|antracite|anthracite|dark gr[ae]y|cinzento[- ]escuro|cinza[- ]escuro|grafite|graphite",
    ),
    "carvao",
  ],
  [w("black|preto|negro"), "preto"],
  [w("white|branco"), "branco"],
  [w("gr[ae]y|cinzento|cinza|mescla|heather"), "cinzento"],
  [w("sage|s[aá]lvia|verde[- ](?:menta|[aá]gua)|mint|menta"), "salvia"],
  [w("olive|oliva|verde[- ]oliva|militar|army|verde[- ]tropa"), "oliva"],
  [w("green|verde|forest|esmeralda|emerald"), "verde"],
  [w("blue|azul|cobalto|cobalt|denim|ganga"), "azul"],
  [w("pink|rosa|blush|salm[aã]o|salmon"), "rosa"],
  [w("lilac|lil[aá]s|lavender|lavanda|purple|roxo|violeta|lilas"), "lilas"],
  [w("mustard|mostarda|yellow|amarelo|manteiga|butter|ocre|ochre"), "amarelo"],
  [w("orange|laranja|terracota|terracotta|rust|ferrugem|tijolo"), "laranja"],
];

export function familyOf(color: string | null | undefined): Family {
  if (!color) return "outra";
  return FAMILY_WORDS.find(([re]) => re.test(color))?.[1] ?? "outra";
}

export type Palette = {
  /** Nome mostrado no painel e gravado em editorial_outfits.palette. */
  name: string;
  /** Ambiente / estilo (legenda dos guias). */
  mood: string;
  /** Cor principal (ex.: parte de cima). */
  a: Family[];
  /** Cor que combina (ex.: calças). */
  b: Family[];
  /** Cores de apoio que também cabem no conjunto (paletas de 5 cores). */
  extra?: Family[];
};

/**
 * Combinações a dois. As 10 primeiras são as da marca (rolos de tecido) e vêm primeiro nas sugestões.
 * As outras vêm do quadro "Combinações de cores atemporais" e da grelha "20+ color combinations".
 */
export const PALETTES: Palette[] = [
  // Marca: rolos de tecido.
  {
    name: "Chocolate e creme",
    mood: "Luxo discreto",
    a: ["chocolate", "castanho"],
    b: ["creme", "bege", "branco"],
  },
  {
    name: "Bege e chocolate",
    mood: "Sofisticado",
    a: ["bege", "camel"],
    b: ["chocolate", "castanho"],
  },
  {
    name: "Azul-marinho e camel",
    mood: "Old money",
    a: ["azul-marinho"],
    b: ["camel", "bege", "castanho"],
  },
  { name: "Azul-marinho e branco", mood: "Polido", a: ["azul-marinho"], b: ["branco", "creme"] },
  { name: "Cinzento e branco", mood: "Limpo", a: ["cinzento"], b: ["branco", "creme"] },
  { name: "Cinzento e bordeaux", mood: "Afirmativo", a: ["cinzento"], b: ["bordeaux"] },
  { name: "Chocolate e preto", mood: "Presença", a: ["chocolate", "castanho"], b: ["preto"] },
  { name: "Preto e cinzento", mood: "Sóbrio", a: ["preto"], b: ["cinzento", "carvao"] },
  { name: "Bege e branco", mood: "Leve", a: ["bege"], b: ["branco", "creme"] },
  { name: "Verde e creme", mood: "Natural", a: ["verde"], b: ["creme", "bege"] },
  // Flat-lays de referência.
  { name: "Preto e bege", mood: "Elegante", a: ["preto"], b: ["bege", "creme"] },
  // Grelha "20+ color combinations".
  { name: "Cinzento e carvão", mood: "Minimalista", a: ["cinzento"], b: ["carvao"] },
  { name: "Branco e azul-claro", mood: "Fresco", a: ["branco"], b: ["azul-claro"] },
  { name: "Preto e verde-oliva", mood: "Militar", a: ["preto"], b: ["oliva"] },
  { name: "Azul-marinho e cinzento", mood: "Versátil", a: ["azul-marinho"], b: ["cinzento"] },
  { name: "Carvão e creme", mood: "Equilibrado", a: ["carvao"], b: ["creme", "bege"] },
  { name: "Sálvia e branco", mood: "Descontraído", a: ["salvia"], b: ["branco", "creme"] },
  { name: "Bordeaux e bege", mood: "Rico", a: ["bordeaux"], b: ["bege", "creme"] },
  { name: "Mostarda e creme", mood: "Alegre", a: ["amarelo"], b: ["creme", "bege"] },
  { name: "Petróleo e branco", mood: "Calmo", a: ["petroleo"], b: ["branco", "creme"] },
  { name: "Rosa e branco", mood: "Suave", a: ["rosa"], b: ["branco", "creme"] },
  { name: "Lilás e cinzento", mood: "Diferente", a: ["lilas"], b: ["cinzento"] },
  { name: "Creme e verde-oliva", mood: "Subtil", a: ["creme", "bege"], b: ["oliva"] },
  { name: "Azul e branco", mood: "Clássico", a: ["azul"], b: ["branco"] },
  { name: "Laranja e creme", mood: "Enérgico", a: ["laranja"], b: ["creme"] },
  // Quadro "Combinações de cores atemporais".
  { name: "Azul-marinho e rosa", mood: "Romântico", a: ["azul-marinho"], b: ["rosa"] },
  { name: "Azul-marinho e sálvia", mood: "Sereno", a: ["azul-marinho"], b: ["salvia"] },
  { name: "Azul-marinho e bordeaux", mood: "Intenso", a: ["azul-marinho"], b: ["bordeaux"] },
  { name: "Taupe e branco", mood: "Neutro", a: ["taupe"], b: ["branco"] },
  { name: "Taupe e azul-claro", mood: "Delicado", a: ["taupe"], b: ["azul-claro"] },
  { name: "Taupe e lilás", mood: "Poético", a: ["taupe"], b: ["lilas"] },
  { name: "Taupe e chocolate", mood: "Tom sobre tom", a: ["taupe"], b: ["chocolate", "castanho"] },
  { name: "Chocolate e sálvia", mood: "Terroso", a: ["chocolate"], b: ["salvia"] },
  {
    name: "Chocolate e azul-claro",
    mood: "Contraste suave",
    a: ["chocolate", "castanho"],
    b: ["azul-claro"],
  },
  { name: "Chocolate e rosa", mood: "Doce", a: ["chocolate"], b: ["rosa"] },
  { name: "Branco e camel", mood: "Solar", a: ["branco"], b: ["camel"] },
  { name: "Branco e preto", mood: "Gráfico", a: ["branco"], b: ["preto"] },
  { name: "Verde-oliva e azul-marinho", mood: "Utilitário", a: ["oliva"], b: ["azul-marinho"] },
  { name: "Verde-oliva e bege", mood: "Campo", a: ["oliva"], b: ["bege"] },
  { name: "Verde-oliva e carvão", mood: "Urbano", a: ["oliva"], b: ["carvao"] },
  { name: "Bege e rosa", mood: "Primaveril", a: ["bege"], b: ["rosa"] },
  { name: "Bege e mostarda", mood: "Luminoso", a: ["bege"], b: ["amarelo"] },
  { name: "Preto e camel", mood: "Chique", a: ["preto"], b: ["camel"] },
  { name: "Preto e verde", mood: "Noturno", a: ["preto"], b: ["verde"] },
  { name: "Preto e azul-claro", mood: "Moderno", a: ["preto"], b: ["azul-claro"] },
  {
    name: "Azul-claro e azul-marinho",
    mood: "Monocromático",
    a: ["azul-claro"],
    b: ["azul-marinho"],
  },
  { name: "Azul-claro e rosa", mood: "Pastel", a: ["azul-claro"], b: ["rosa"] },
  { name: "Cinzento e sálvia", mood: "Tranquilo", a: ["cinzento"], b: ["salvia"] },
  { name: "Cinzento e azul", mood: "Profissional", a: ["cinzento"], b: ["azul"] },
  { name: "Bordeaux e azul-claro", mood: "Inesperado", a: ["bordeaux"], b: ["azul-claro"] },
  { name: "Bordeaux e camel", mood: "Outonal", a: ["bordeaux"], b: ["camel"] },
];

/** Paletas de 5 cores ("5 viral color combinations"): qualquer mistura destas cores funciona. */
export const LOOKS: Palette[] = [
  {
    name: "Clássico intemporal",
    mood: "Timeless",
    a: ["branco", "cinzento"],
    b: ["azul-marinho", "bege", "preto"],
  },
  {
    name: "Rico e marcante",
    mood: "Rich & bold",
    a: ["oliva", "verde", "creme"],
    b: ["chocolate", "azul-marinho", "carvao"],
  },
  {
    name: "Quente e terroso",
    mood: "Warm & earthy",
    a: ["taupe", "camel", "oliva"],
    b: ["creme", "chocolate", "castanho"],
  },
  {
    name: "Fresco",
    mood: "Cool & fresh",
    a: ["petroleo", "azul-claro", "branco"],
    b: ["cinzento", "azul-marinho"],
  },
  {
    name: "Moderno e sóbrio",
    mood: "Modern & sleek",
    a: ["preto", "carvao", "bordeaux"],
    b: ["azul", "cinzento"],
  },
];

export const ALL_PALETTES: Palette[] = [...PALETTES, ...LOOKS];

/** Cores de base que acompanham qualquer paleta em calçado e acessórios. */
export const NEUTRALS: Family[] = ["preto", "branco"];

export const paletteByName = (name: string | null | undefined) =>
  ALL_PALETTES.find((p) => p.name === name);

/** Amostras (hex) de uma paleta, sem repetir, pela ordem a → b → extra. */
export const paletteSwatches = (p: Palette) =>
  [...new Set([...p.a, ...p.b, ...(p.extra ?? [])])].map((f) => FAMILY_INFO[f]);

/** Paleta de 5 cores (qualquer par de cores dela combina)? */
export const isLook = (p: Palette) => LOOKS.includes(p);
const familiesOf = (p: Palette) => new Set<Family>([...p.a, ...p.b, ...(p.extra ?? [])]);

/**
 * As cores de um conjunto cabem nesta paleta?
 * - Combinação a dois: há pelo menos uma peça de cada lado (a e b) e o resto é dessas cores ou preto/branco.
 * - Paleta de 5 cores: todas as cores do conjunto são da paleta (preto/branco aceites) e há pelo menos 2 cores dela.
 * Cores desconhecidas ("outra") ou peças sem cor não contam contra.
 */
export function paletteFits(p: Palette, colors: (string | null | undefined)[]): boolean {
  const fams = colors.map(familyOf).filter((f) => f !== "outra");
  if (fams.length < 2) return false;
  const allowed = familiesOf(p);
  if (!fams.every((f) => allowed.has(f) || NEUTRALS.includes(f))) return false;
  if (isLook(p)) return new Set(fams.filter((f) => allowed.has(f))).size >= 2;
  return fams.some((f) => p.a.includes(f)) && fams.some((f) => p.b.includes(f));
}

/** Paletas em que as cores do conjunto cabem (combinações a dois primeiro). */
export const matchingPalettes = (colors: (string | null | undefined)[]) =>
  ALL_PALETTES.filter((p) => paletteFits(p, colors));

/** A cor serve para a paleta escolhida (é dela ou é preto/branco)? */
export const colorInPalette = (p: Palette, color: string | null | undefined) => {
  const f = familyOf(color);
  return familiesOf(p).has(f) || NEUTRALS.includes(f);
};
