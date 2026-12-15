/**
 * Reconhecimento de peças para o manequim 3D: tipo, corte, material e construção.
 *
 * Fonte principal: os dados do produto (nome, subcategoria, categoria, descrição do fornecedor).
 * Não há reconhecimento visual: as fotografias só servem para ler a cor dominante. Por isso nada
 * aqui afirma que um tecido foi confirmado pela imagem, e cada resultado diz de onde veio.
 *
 * Módulo puro (sem React/three) para poder ser testado.
 */

export type Region = "upper" | "outer" | "lower" | "feet" | "accessory" | "bag";
/** Camada no corpo, de dentro para fora. */
export type Layer = "base" | "mid" | "outer";

export type GarmentKind =
  // parte de cima
  | "tshirt"
  | "polo"
  | "formal_shirt"
  | "casual_shirt"
  | "sweater"
  | "sweatshirt"
  | "hoodie"
  | "cardigan"
  // casacos
  | "blazer"
  | "formal_jacket"
  | "leather_jacket"
  | "jacket"
  | "coat"
  | "waistcoat"
  // parte de baixo
  | "formal_trousers"
  | "tailored_trousers"
  | "chinos"
  | "jeans"
  | "cargo"
  | "shorts"
  | "joggers"
  | "sweatpants"
  | "casual_trousers"
  | "skirt"
  // calçado
  | "sneakers"
  | "loafers"
  | "oxford"
  | "derby"
  | "boots"
  | "casual_shoes"
  // acessórios
  | "belt"
  | "watch"
  | "sunglasses"
  | "scarf"
  | "tie"
  | "hat"
  | "bag";

export const KIND_LABEL: Record<GarmentKind, string> = {
  tshirt: "T-shirt",
  polo: "Polo",
  formal_shirt: "Camisa formal",
  casual_shirt: "Camisa casual",
  sweater: "Camisola de malha",
  sweatshirt: "Sweatshirt",
  hoodie: "Sweatshirt com capuz",
  cardigan: "Casaco de malha (cardigan)",
  blazer: "Blazer",
  formal_jacket: "Casaco formal",
  leather_jacket: "Blusão de couro",
  jacket: "Blusão",
  coat: "Sobretudo / casaco comprido",
  waistcoat: "Colete",
  formal_trousers: "Calças formais",
  tailored_trousers: "Calças de alfaiataria",
  chinos: "Chinos",
  jeans: "Calças de ganga",
  cargo: "Calças cargo",
  shorts: "Calções",
  joggers: "Joggers",
  sweatpants: "Calças de fato de treino",
  casual_trousers: "Calças casuais",
  skirt: "Saia",
  sneakers: "Sapatilhas",
  loafers: "Mocassins / loafers",
  oxford: "Sapatos Oxford",
  derby: "Sapatos Derby",
  boots: "Botas",
  casual_shoes: "Sapatos casuais",
  belt: "Cinto",
  watch: "Relógio",
  sunglasses: "Óculos de sol",
  scarf: "Cachecol",
  tie: "Gravata",
  hat: "Chapéu / boné",
  bag: "Mala",
};

export const KIND_REGION: Record<GarmentKind, Region> = {
  tshirt: "upper",
  polo: "upper",
  formal_shirt: "upper",
  casual_shirt: "upper",
  sweater: "upper",
  sweatshirt: "upper",
  hoodie: "upper",
  cardigan: "outer",
  blazer: "outer",
  formal_jacket: "outer",
  leather_jacket: "outer",
  jacket: "outer",
  coat: "outer",
  waistcoat: "outer",
  formal_trousers: "lower",
  tailored_trousers: "lower",
  chinos: "lower",
  jeans: "lower",
  cargo: "lower",
  shorts: "lower",
  joggers: "lower",
  sweatpants: "lower",
  casual_trousers: "lower",
  skirt: "lower",
  sneakers: "feet",
  loafers: "feet",
  oxford: "feet",
  derby: "feet",
  boots: "feet",
  casual_shoes: "feet",
  belt: "accessory",
  watch: "accessory",
  sunglasses: "accessory",
  scarf: "accessory",
  tie: "accessory",
  hat: "accessory",
  bag: "bag",
};

/** Camada de cada peça de tronco: camisa por baixo da camisola, camisola por baixo do casaco. */
export const KIND_LAYER: Partial<Record<GarmentKind, Layer>> = {
  tshirt: "base",
  polo: "base",
  formal_shirt: "base",
  casual_shirt: "base",
  sweater: "mid",
  sweatshirt: "mid",
  hoodie: "mid",
  cardigan: "mid",
  waistcoat: "mid",
  blazer: "outer",
  formal_jacket: "outer",
  leather_jacket: "outer",
  jacket: "outer",
  coat: "outer",
};

export type Fit = "slim" | "regular" | "relaxed" | "oversized" | "straight" | "wide" | "tapered";
export const FIT_LABEL: Record<Fit, string> = {
  slim: "Slim fit",
  regular: "Regular fit",
  relaxed: "Relaxed fit",
  oversized: "Oversized",
  straight: "Straight fit",
  wide: "Wide-leg",
  tapered: "Tapered",
};
export const UPPER_FITS: Fit[] = ["slim", "regular", "relaxed", "oversized"];
export const LOWER_FITS: Fit[] = ["slim", "regular", "straight", "relaxed", "wide", "tapered"];

export type Material =
  | "cotton"
  | "wool"
  | "cashmere"
  | "linen"
  | "denim"
  | "leather"
  | "faux_leather"
  | "suede"
  | "polyester"
  | "satin"
  | "nylon"
  | "knit"
  | "technical"
  | "canvas"
  | "metal"
  | "acetate";

export const MATERIAL_LABEL: Record<Material, string> = {
  cotton: "Algodão",
  wool: "Lã",
  cashmere: "Caxemira",
  linen: "Linho",
  denim: "Ganga (denim)",
  leather: "Couro",
  faux_leather: "Pele sintética",
  suede: "Camurça",
  polyester: "Poliéster",
  satin: "Cetim",
  nylon: "Nylon",
  knit: "Malha",
  technical: "Tecido técnico",
  canvas: "Lona",
  metal: "Metal",
  acetate: "Acetato",
};

/**
 * De onde veio o material:
 * - "fabricante": composição indicada na descrição do fornecedor ("Material: Poliéster", "100% lã");
 * - "nome": dito no nome do produto ("Mocassins de camurça");
 * - "tipo": típico deste tipo de peça (ganga para jeans), não confirmado;
 * - "desconhecido": sem informação; usa-se um acabamento neutro.
 */
export type MaterialSource = "fabricante" | "nome" | "tipo" | "desconhecido";

export type SleeveLength = "none" | "short" | "long";
export type Neckline =
  "crew" | "v" | "shirt_collar" | "polo_collar" | "half_zip" | "hood" | "lapel" | "stand" | "none";
export type Closure = "none" | "buttons" | "zip" | "half_zip";

export type GarmentProfile = {
  kind: GarmentKind;
  region: Region;
  layer?: Layer | undefined;
  /** 0–1. Abaixo de LOW_CONFIDENCE a peça fica «Precisa de revisão». */
  confidence: number;
  fit: Fit;
  /** true quando o corte não vem dos dados e é o habitual deste tipo de peça. */
  fitEstimated: boolean;
  materials: Material[];
  materialSource: MaterialSource;
  /** Mistura de fibras indicada pelo fabricante. */
  blend: boolean;
  sleeve: SleeveLength;
  neckline: Neckline;
  closure: Closure;
  /** Provas usadas, em linguagem simples, para mostrar no painel. */
  evidence: string[];
  /** Contradições nos dados (ex.: nome diz «com capuz», ficha diz «Com capuz: Não»). */
  conflicts: string[];
};

export const LOW_CONFIDENCE = 0.6;

export type ProductInfo = {
  title?: string | null | undefined;
  category?: string | null | undefined;
  garment_type?: string | null | undefined;
  description?: string | null | undefined;
};

type Rule = { kind: GarmentKind; re: RegExp };

// Ordem importa: o mais específico primeiro ("blusão de couro" antes de "blusão", "sapatos oxford"
// antes de "camisa oxford"). As expressões cobrem português e o inglês dos fornecedores.
const RULES: Rule[] = [
  { kind: "hoodie", re: /\b(hoodies?|sweat(shirt)?s? com capuz|moletons? com capuz)\b/i },
  { kind: "sweatshirt", re: /\b(sweatshirts?|moletons?|crewneck sweat)\b/i },
  { kind: "cardigan", re: /\b(cardigans?|casacos? de malha)\b/i },
  { kind: "waistcoat", re: /\b(waistcoats?|vests?|coletes?|gilets?)\b/i },
  { kind: "blazer", re: /\b(blazers?|sport coats?|casacos? de fato)\b/i },
  {
    kind: "leather_jacket",
    re: /\b(leather jackets?|biker|blus(ão|ões|ao) de (couro|pele)|casacos? de (couro|pele)( sint[eé]tica)?|jaquetas? de (couro|pele))\b/i,
  },
  {
    kind: "coat",
    re: /\b(overcoats?|trench( coats?)?|sobretudos?|parkas?|gabardinas?|casacos? compridos?|long coats?)\b/i,
  },
  { kind: "formal_jacket", re: /\b(suit jackets?|casacos? formais?|casaco social)\b/i },
  {
    kind: "jacket",
    re: /\b(jackets?|jaquetas?|blus(ão|ões|ao)|bombers?|anoraks?|corta-?ventos?|windbreakers?)\b/i,
  },
  { kind: "polo", re: /\b(polos?|polo shirts?)\b/i },
  { kind: "tshirt", re: /\b(t-?shirts?|tees?|camisetas?)\b/i },
  {
    kind: "formal_shirt",
    re: /\b(dress shirts?|formal shirts?|camisas? (sociais|social|formais?|de cerim[oó]nia))\b/i,
  },
  {
    kind: "casual_shirt",
    re: /\b(oxford shirts?|camisas? oxford|flannel|flanela|overshirts?|camisas? de linho|camisas? casuais?)\b/i,
  },
  {
    kind: "sweater",
    re: /\b(sweaters?|jumpers?|pullovers?|camisolas?|knitwear|su[eé]teres?|malhas?|turtlenecks?|gola alta)\b|\btric[oô](?![a-zà-ÿ])/i,
  },
  { kind: "jeans", re: /\b(jeans|ganga|gangas|denim (pants|trousers)|cal[cç]as? de ganga)\b/i },
  { kind: "cargo", re: /\b(cargo( pants| trousers)?|cal[cç]as? cargo)\b/i },
  { kind: "chinos", re: /\b(chinos?)\b/i },
  { kind: "joggers", re: /\b(joggers?|jogging)\b/i },
  {
    kind: "sweatpants",
    re: /\b(sweatpants|track ?pants|cal[cç]as? de (fato de treino|treino|moletom))\b/i,
  },
  { kind: "shorts", re: /\b(shorts|cal[cç](õ|o)es|bermudas?)\b/i },
  {
    kind: "tailored_trousers",
    re: /\b(tailored (pants|trousers)|cal[cç]as? de alfaiataria|pleated (pants|trousers)|cal[cç]as? com pin[cç]as)\b/i,
  },
  {
    kind: "formal_trousers",
    re: /\b(dress (pants|trousers)|suit (pants|trousers)|formal (pants|trousers)|cal[cç]as? (sociais|social|de fato|formais?|de terno))\b/i,
  },
  { kind: "skirt", re: /\b(skirts?|saias?)\b/i },
  { kind: "casual_trousers", re: /\b(trousers|pants|cal[cç]as?)\b/i },
  { kind: "sneakers", re: /\b(sneakers?|trainers?|sapatilhas|t[eê]nis)\b/i },
  { kind: "boots", re: /\b(boots?|botas?|botins?|chelsea)\b/i },
  { kind: "loafers", re: /\b(loafers?|mocassins?|mocassim|moccasins?|penny|driving shoes)\b/i },
  { kind: "oxford", re: /\b(oxford (shoes?|brogues?)|sapatos? oxford|oxfords|brogues?)\b/i },
  { kind: "derby", re: /\b(derby|derbies|bluchers?)\b/i },
  { kind: "casual_shoes", re: /\b(shoes?|sapatos?|cal[cç]ado)\b/i },
  { kind: "belt", re: /\b(belts?|cintos?)\b/i },
  { kind: "watch", re: /\b(watch(es)?|rel[oó]gios?)\b/i },
  { kind: "sunglasses", re: /\b(sunglasses|[oó]culos)\b/i },
  { kind: "scarf", re: /\b(scarf|scarves|cachec[oó](l|is)|echarpes?|len[cç]os? de pesco[cç]o)\b/i },
  { kind: "tie", re: /\b(ties?|neckties?|gravatas?)\b/i },
  { kind: "hat", re: /\b(hats?|baseball caps?|beanies?|chap[eé]us?|bon[eé]s?|gorros?|fedora)\b/i },
  {
    kind: "bag",
    re: /\b(bags?|malas?|bolsas?|mochilas?|backpacks?|totes?|clutch|carteiras?|wallets?)\b/i,
  },
  // "camisa" genérica fica no fim: "camisa polo" já foi apanhada como polo.
  { kind: "casual_shirt", re: /\b(shirts?|camisas?|blusas?|blouses?)\b/i },
];

/** Subcategorias da loja (src/lib/taxonomy.ts) → tipo provável. */
const SUBCATEGORY_KIND: Record<string, GarmentKind> = {
  Polos: "polo",
  "T-shirts": "tshirt",
  Camisas: "casual_shirt",
  Camisolas: "sweater",
  Sweatshirts: "sweatshirt",
  Cardigans: "cardigan",
  Blazers: "blazer",
  Blusões: "jacket",
  Casacos: "jacket",
  Gangas: "jeans",
  Sociais: "formal_trousers",
  Casuais: "casual_trousers",
  Sapatilhas: "sneakers",
  Mocassins: "loafers",
  Loafers: "loafers",
  Sapatos: "casual_shoes",
  Botas: "boots",
  Cintos: "belt",
  Cachecóis: "scarf",
  Saias: "skirt",
};

/** Categoria da loja → tipo genérico (último recurso, com confiança baixa). */
const CATEGORY_KIND: Record<string, GarmentKind> = {
  Camisas: "casual_shirt",
  Camisolas: "sweater",
  Casacos: "jacket",
  Calças: "casual_trousers",
  Calçado: "casual_shoes",
  Malas: "bag",
  Acessórios: "belt",
};

function matchKind(text: string | null | undefined): GarmentKind | null {
  if (!text) return null;
  for (const r of RULES) if (r.re.test(text)) return r.kind;
  return null;
}

/** Linhas "Campo: valor" da ficha do fornecedor (AliExpress/CJ). */
export function attributes(description: string | null | undefined): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const line of (description ?? "").split(/\n|(?<=\.)\s+(?=[A-ZÀ-Ý][a-zà-ÿ ]{2,30}:)/)) {
    const m = /^\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ()]{1,40}?)\s*:\s*(.+?)\s*$/.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase().replace(/\s+/g, " ").trim();
    (out[key] ??= []).push(m[2]!);
  }
  return out;
}

const MATERIAL_WORDS: [Material, RegExp][] = [
  [
    "faux_leather",
    /\b(pele sint[eé]tica|faux leather|pu leather|couro sint[eé]tico|vegan leather|pele vegana|\bpu\b)/i,
  ],
  ["suede", /\b(camur[cç]a|suede|nobuck|nubuck)\b/i],
  ["leather", /\b(couro|leather|pele genu[ií]na|genuine leather|pele de vaca|cowhide)\b/i],
  ["denim", /\b(denim|ganga)\b/i],
  ["cashmere", /\b(cashmere|caxemira|cachemira)\b/i],
  ["wool", /\b(l[aã]|wool|merino|lambswool|tweed)\b/i],
  ["linen", /\b(linho|linen)\b/i],
  ["satin", /\b(cetim|satin|seda|silk)\b/i],
  ["nylon", /\b(nylon|n[aá]ilon|poliamida|polyamide)\b/i],
  ["polyester", /\b(poli[eé]ster|polyester|poliester)\b/i],
  ["technical", /\b(softshell|gore-?tex|imperme[aá]vel|waterproof|tecido t[eé]cnico)\b/i],
  ["cotton", /\b(algod[aã]o|cotton)\b/i],
  ["knit", /\b(malha|knit(ted)?|tric[oô]|waffle)\b/i],
  ["canvas", /\b(lona|canvas)\b/i],
];

function materialsIn(text: string): Material[] {
  const found: Material[] = [];
  for (const [m, re] of MATERIAL_WORDS) {
    if (!re.test(text)) continue;
    // "pele sintética" não é couro; "couro" dentro de "couro sintético" também não.
    if (m === "leather" && found.includes("faux_leather")) continue;
    found.push(m);
  }
  return found;
}

const TYPICAL_MATERIAL: Partial<Record<GarmentKind, Material>> = {
  tshirt: "cotton",
  polo: "cotton",
  formal_shirt: "cotton",
  casual_shirt: "cotton",
  sweater: "knit",
  cardigan: "knit",
  sweatshirt: "cotton",
  hoodie: "cotton",
  blazer: "wool",
  formal_jacket: "wool",
  leather_jacket: "leather",
  coat: "wool",
  jacket: "polyester",
  waistcoat: "wool",
  formal_trousers: "wool",
  tailored_trousers: "wool",
  chinos: "cotton",
  jeans: "denim",
  cargo: "cotton",
  shorts: "cotton",
  joggers: "cotton",
  sweatpants: "cotton",
  casual_trousers: "cotton",
  sneakers: "leather",
  loafers: "leather",
  oxford: "leather",
  derby: "leather",
  boots: "leather",
  casual_shoes: "leather",
  belt: "leather",
  watch: "metal",
  sunglasses: "acetate",
  scarf: "wool",
  tie: "satin",
  hat: "wool",
  bag: "leather",
};

const FIT_WORDS: [Fit, RegExp][] = [
  ["oversized", /\b(over-?sized?|oversize|drop(ped)? shoulders?|ombro desca[ií]do)\b/i],
  ["wide", /\b(wide[- ]leg|perna (larga|ampla)|palazzo|baggy)\b/i],
  ["tapered", /\b(tapered|afunilad[ao]s?|cenoura|carrot)\b/i],
  ["slim", /\b(slim|skinny|ajustad[ao]s?|justo|justa|muscle fit)\b/i],
  ["straight", /\b(straight|reto|reta|corte direito|perna direita)\b/i],
  ["relaxed", /\b(relaxed|loose|solto|solta|folgad[ao]s?|largo|larga|comfort fit)\b/i],
  ["regular", /\b(regular|cl[aá]ssico|classic fit|normal fit)\b/i],
];

const TYPICAL_FIT: Partial<Record<GarmentKind, Fit>> = {
  hoodie: "relaxed",
  sweatshirt: "relaxed",
  coat: "regular",
  formal_trousers: "straight",
  tailored_trousers: "straight",
  jeans: "straight",
  chinos: "slim",
  cargo: "relaxed",
  joggers: "tapered",
  sweatpants: "relaxed",
};

function normalizeFit(fit: Fit, region: Region): Fit {
  // Cortes de calças em peças de cima (e vice-versa) passam para o equivalente.
  if (region === "upper" || region === "outer") {
    if (fit === "straight" || fit === "tapered") return "regular";
    if (fit === "wide") return "relaxed";
  }
  return fit;
}

const DEFAULT_SLEEVE: Partial<Record<GarmentKind, SleeveLength>> = {
  tshirt: "short",
  polo: "short",
  waistcoat: "none",
};

const DEFAULT_NECK: Partial<Record<GarmentKind, Neckline>> = {
  tshirt: "crew",
  polo: "polo_collar",
  formal_shirt: "shirt_collar",
  casual_shirt: "shirt_collar",
  sweater: "crew",
  sweatshirt: "crew",
  hoodie: "hood",
  cardigan: "v",
  blazer: "lapel",
  formal_jacket: "lapel",
  leather_jacket: "shirt_collar",
  jacket: "stand",
  coat: "lapel",
  waistcoat: "v",
};

const DEFAULT_CLOSURE: Partial<Record<GarmentKind, Closure>> = {
  polo: "buttons",
  formal_shirt: "buttons",
  casual_shirt: "buttons",
  cardigan: "buttons",
  blazer: "buttons",
  formal_jacket: "buttons",
  coat: "buttons",
  waistcoat: "buttons",
  leather_jacket: "zip",
  jacket: "zip",
};

export function classifyGarment(p: ProductInfo): GarmentProfile {
  const title = p.title ?? "";
  const desc = p.description ?? "";
  const attrs = attributes(desc);
  const evidence: string[] = [];
  const conflicts: string[] = [];

  // 1) Tipo: nome > subcategoria > descrição > categoria.
  const byTitle = matchKind(title);
  const bySub = p.garment_type
    ? (SUBCATEGORY_KIND[p.garment_type] ?? matchKind(p.garment_type))
    : null;
  const byDesc = matchKind(desc.slice(0, 600));
  const byCategory = p.category ? (CATEGORY_KIND[p.category] ?? null) : null;

  let kind: GarmentKind;
  let confidence: number;
  if (byTitle) {
    kind = byTitle;
    confidence = 0.8;
    evidence.push(`Nome «${title}» → ${KIND_LABEL[byTitle]}`);
    // Um nome genérico ("Calças", "Sapatos") ganha detalhe com a subcategoria se for da mesma zona.
    if (bySub && bySub !== kind && KIND_REGION[bySub] === KIND_REGION[kind] && isGeneric(kind)) {
      kind = bySub;
      evidence.push(`Subcategoria «${p.garment_type}» → ${KIND_LABEL[bySub]}`);
    }
  } else if (bySub) {
    kind = bySub;
    confidence = 0.7;
    evidence.push(`Subcategoria «${p.garment_type}» → ${KIND_LABEL[bySub]}`);
  } else if (byDesc) {
    kind = byDesc;
    confidence = 0.55;
    evidence.push(`Descrição do fornecedor → ${KIND_LABEL[byDesc]}`);
  } else if (byCategory) {
    kind = byCategory;
    confidence = 0.4;
    evidence.push(`Só a categoria «${p.category}»: modelo genérico`);
  } else {
    kind = "casual_shirt";
    confidence = 0.1;
    evidence.push("Sem dados para reconhecer a peça");
  }

  // Descrição detalha nomes genéricos ("Calças sociais Observação…", "Sapatos de couro … Sapatos Sociais Formais").
  if (
    byDesc &&
    byDesc !== kind &&
    KIND_REGION[byDesc] === KIND_REGION[kind] &&
    isGeneric(kind) &&
    !isGeneric(byDesc)
  ) {
    kind = byDesc;
    evidence.push(`Descrição → ${KIND_LABEL[byDesc]}`);
  }
  if (
    /\b(sapatos? sociais|formal shoes|dress shoes|sapatos? formais)\b/i.test(`${title} ${desc}`) &&
    kind === "casual_shoes"
  ) {
    kind = "derby";
    evidence.push("Descrição: sapatos sociais/formais → modelo Derby de couro");
  }

  // Concordância entre fontes sobe a confiança; zonas diferentes baixam-na.
  const region = KIND_REGION[kind];
  for (const other of [bySub, byCategory]) {
    if (!other) continue;
    if (other === kind) confidence += 0.1;
    else if (KIND_REGION[other] === region || isOuterUpper(KIND_REGION[other], region))
      confidence += 0.05;
    else {
      confidence -= 0.25;
      conflicts.push(
        `A categoria/subcategoria indica ${KIND_LABEL[other]}, o nome indica ${KIND_LABEL[kind]}`,
      );
    }
  }
  confidence = Math.max(0, Math.min(0.97, confidence));

  // 2) Corte: nome/descrição; senão o habitual do tipo (marcado como estimado).
  const all = `${title}\n${desc}`;
  let fit: Fit | null = null;
  const fitAttr = (
    attrs["fit"] ??
    attrs["tipo de ajuste"] ??
    attrs["ajuste"] ??
    attrs["estilo de ajuste"] ??
    []
  ).join(" ");
  for (const [f, re] of FIT_WORDS) {
    if (re.test(title) || re.test(fitAttr)) {
      fit = f;
      evidence.push(`Corte indicado: ${FIT_LABEL[f]}`);
      break;
    }
  }
  if (!fit) {
    for (const [f, re] of FIT_WORDS) {
      if (re.test(desc)) {
        fit = f;
        evidence.push(`Corte na descrição: ${FIT_LABEL[f]}`);
        break;
      }
    }
  }
  const fitEstimated = !fit;
  fit = normalizeFit(fit ?? TYPICAL_FIT[kind] ?? "regular", region);

  // 3) Material: ficha do fabricante > nome > típico do tipo.
  const declared = [
    ...(attrs["material"] ?? []),
    ...(attrs["tecido"] ?? []),
    ...(attrs["composição"] ?? []),
    ...(attrs["composicao"] ?? []),
    ...(attrs["material da parte superior"] ?? []),
    ...(attrs["material do cabedal"] ?? []),
    ...(attrs["fabric"] ?? []),
  ].join(" ");
  const pct = [...desc.matchAll(/\b\d{1,3}\s?%\s?([A-Za-zÀ-ÿ ]{3,30})/g)]
    .map((m) => m[1])
    .join(" ");
  let materials = materialsIn(`${declared} ${pct}`);
  let materialSource: MaterialSource = "desconhecido";
  if (materials.length) {
    materialSource = "fabricante";
    evidence.push(`Ficha do fornecedor: ${materials.map((m) => MATERIAL_LABEL[m]).join(" + ")}`);
  }
  const titleMaterials = materialsIn(title);
  if (titleMaterials.length) {
    if (!materials.length) {
      materials = titleMaterials;
      materialSource = "nome";
      evidence.push(`Nome do produto: ${titleMaterials.map((m) => MATERIAL_LABEL[m]).join(" + ")}`);
    } else if (
      !titleMaterials.some(
        (m) => materials.includes(m) || (m === "leather" && materials.includes("faux_leather")),
      )
    ) {
      conflicts.push(
        `O nome diz ${titleMaterials.map((m) => MATERIAL_LABEL[m]).join("/")}, a ficha diz ${materials.map((m) => MATERIAL_LABEL[m]).join("/")}`,
      );
    }
  }
  // Pele sintética de poliéster: o aspeto é de couro.
  if (materials.includes("polyester") && /pele sint[eé]tica|faux leather|pu leather/i.test(title)) {
    materials = ["faux_leather", ...materials.filter((m) => m !== "faux_leather")];
  }
  if (!materials.length) {
    const typical = TYPICAL_MATERIAL[kind];
    if (typical) {
      materials = [typical];
      materialSource = "tipo";
    }
  }
  // Malha: polos e camisolas "de malha" mantêm a fibra e ganham a estrutura tricotada.
  if (
    /\b(malha|knit|tric[oô]|waffle)\b/i.test(
      `${title} ${attrs["artesanato de tecelagem"]?.join(" ") ?? ""}`,
    ) &&
    !materials.includes("knit")
  ) {
    materials = [...materials, "knit"];
  }
  const blend =
    /mistura|blend|mesclad/i.test(declared) || materials.filter((m) => m !== "knit").length > 1;

  // 4) Construção: mangas, gola e fecho.
  let sleeve: SleeveLength = DEFAULT_SLEEVE[kind] ?? "long";
  const sleeveAttr = (
    attrs["comprimento da manga (cm)"] ??
    attrs["comprimento da manga"] ??
    attrs["manga"] ??
    attrs["sleeve length"] ??
    []
  ).join(" ");
  if (/curt|short|half/i.test(sleeveAttr) || /manga curta|short sleeve/i.test(all))
    sleeve = "short";
  else if (/cheio|compri|full|long/i.test(sleeveAttr) || /manga comprida|long sleeve/i.test(title))
    sleeve = "long";
  if (/sem mangas|sleeveless|cava/i.test(title)) sleeve = "none";
  if (sleeveAttr)
    evidence.push(
      `Manga: ${sleeve === "short" ? "curta" : sleeve === "long" ? "comprida" : "sem manga"} (ficha)`,
    );
  if (region === "lower" || region === "feet" || region === "accessory" || region === "bag")
    sleeve = "none";

  let neckline: Neckline = DEFAULT_NECK[kind] ?? "none";
  let closure: Closure = DEFAULT_CLOSURE[kind] ?? "none";
  if (/meio fecho|half[- ]?zip|quarter[- ]?zip|1\/4 zip/i.test(all)) {
    neckline = "half_zip";
    closure = "half_zip";
    evidence.push("Meio fecho de correr na gola");
  } else if (
    /gola em v|decote em v|v-?neck|gola v\b/i.test(all) &&
    region === "upper" &&
    kind !== "polo"
  ) {
    neckline = "v";
  } else if (/gola alta|turtleneck|mock neck/i.test(all) && region === "upper") {
    neckline = "stand";
  }
  if (/gola dobrada|turn-?down collar|lapela/i.test(all) && region === "outer")
    neckline = "shirt_collar";
  const hoodAttr = (attrs["com capuz"] ?? attrs["hooded"] ?? []).join(" ");
  const hoodTitle = /\b(com capuz|hooded|hoodie)\b/i.test(title);
  if (hoodTitle) neckline = "hood";
  if (hoodTitle && /^\s*(não|nao|no)\b/i.test(hoodAttr)) {
    conflicts.push("O nome diz «com capuz», a ficha do fornecedor diz «Com capuz: Não»");
  }
  const fecho = (attrs["tipo de fecho"] ?? attrs["closure type"] ?? []).join(" ");
  if (/z[ií]per|zipper|zip|fecho de correr/i.test(fecho) && closure !== "half_zip") closure = "zip";
  else if (/bot(ão|ões|oes)|button/i.test(fecho)) closure = "buttons";

  if (conflicts.length) confidence = Math.min(confidence, LOW_CONFIDENCE - 0.05);

  return {
    kind,
    region,
    layer: KIND_LAYER[kind],
    confidence: Math.round(confidence * 100) / 100,
    fit,
    fitEstimated,
    materials,
    materialSource,
    blend,
    sleeve,
    neckline,
    closure,
    evidence,
    conflicts,
  };
}

function isGeneric(k: GarmentKind) {
  return k === "casual_trousers" || k === "casual_shoes" || k === "casual_shirt" || k === "jacket";
}
function isOuterUpper(a: Region, b: Region) {
  return (a === "upper" || a === "outer") && (b === "upper" || b === "outer");
}

/** Material principal para o aspeto (a malha manda na textura quando existe). */
export function surfaceMaterial(p: Pick<GarmentProfile, "materials" | "kind">): Material | null {
  if (p.materials.includes("knit") && p.materials.length) return "knit";
  return p.materials[0] ?? null;
}
