/**
 * Registo de modelos 3D de peças e correspondência produto → modelo.
 *
 * Cada modelo é um molde reutilizável (não há uma cena por conjunto). Hoje todos são geometria
 * procedimental gerada no navegador (`glb: null`): o contrato já prevê um ficheiro GLB/GLTF por
 * molde para quando existirem modelos de roupa licenciados. Enquanto `glb` for null, a
 * representação é sempre «aproximada»: forma, corte e tecido do tipo certo, sem os detalhes
 * próprios do produto (padrões, logótipos, bordados).
 *
 * Módulo puro (sem React/three) para poder ser testado.
 */
import {
  LOW_CONFIDENCE,
  LOWER_FITS,
  UPPER_FITS,
  type Fit,
  type GarmentKind,
  type GarmentProfile,
  type Material,
  type Region,
} from "./classify";

export type ConstructionDetail =
  | "gola"
  | "gola de polo"
  | "gola redonda canelada"
  | "capuz"
  | "lapelas"
  | "carcela com botões"
  | "fecho de correr"
  | "botões"
  | "punhos"
  | "bainha canelada"
  | "bolsos"
  | "bolso canguru"
  | "costuras"
  | "cós"
  | "passadores"
  | "braguilha"
  | "vinco"
  | "pespontos contrastantes"
  | "bolsos laterais (cargo)"
  | "punho elástico"
  | "sola"
  | "salto"
  | "atacadores"
  | "biqueira"
  | "presilha (penny)"
  | "cano"
  | "fivela"
  | "mostrador"
  | "franjas"
  | "alça";

export type GarmentTemplate = {
  id: string;
  label: string;
  region: Region;
  kinds: GarmentKind[];
  fits: Fit[];
  materials: Material[];
  /** Modelo GLB/GLTF licenciado; null = geometria procedimental. */
  glb: string | null;
  /** Medidas por omissão no manequim de 1,80 m (metros). */
  dimensions: { length: number; ease: number };
  /** Detalhes de construção que o molde desenha. */
  details: ConstructionDetail[];
  /** O que pode ser ajustado por produto. */
  params: ("cor" | "corte" | "material" | "manga" | "gola" | "fecho")[];
};

const FABRICS: Material[] = [
  "cotton",
  "wool",
  "cashmere",
  "linen",
  "polyester",
  "nylon",
  "knit",
  "technical",
  "satin",
];
const LEATHERS: Material[] = ["leather", "faux_leather", "suede"];

export const TEMPLATES: GarmentTemplate[] = [
  {
    id: "top.tshirt",
    label: "T-shirt (gola redonda)",
    region: "upper",
    kinds: ["tshirt"],
    fits: UPPER_FITS,
    materials: FABRICS,
    glb: null,
    dimensions: { length: 0.7, ease: 0.02 },
    details: ["gola redonda canelada", "costuras"],
    params: ["cor", "corte", "material", "manga"],
  },
  {
    id: "top.polo",
    label: "Polo com gola e carcela",
    region: "upper",
    kinds: ["polo"],
    fits: UPPER_FITS,
    materials: FABRICS,
    glb: null,
    dimensions: { length: 0.71, ease: 0.02 },
    details: ["gola de polo", "carcela com botões", "costuras"],
    params: ["cor", "corte", "material", "manga", "gola"],
  },
  {
    id: "top.shirt",
    label: "Camisa com colarinho e botões",
    region: "upper",
    kinds: ["formal_shirt", "casual_shirt"],
    fits: UPPER_FITS,
    materials: FABRICS,
    glb: null,
    dimensions: { length: 0.76, ease: 0.016 },
    details: ["gola", "carcela com botões", "punhos", "costuras"],
    params: ["cor", "corte", "material", "manga"],
  },
  {
    id: "top.knit",
    label: "Camisola de malha",
    region: "upper",
    kinds: ["sweater"],
    fits: UPPER_FITS,
    materials: [...FABRICS],
    glb: null,
    dimensions: { length: 0.7, ease: 0.026 },
    details: ["gola redonda canelada", "punhos", "bainha canelada"],
    params: ["cor", "corte", "material", "gola", "fecho"],
  },
  {
    id: "top.sweat",
    label: "Sweatshirt / hoodie",
    region: "upper",
    kinds: ["sweatshirt", "hoodie"],
    fits: UPPER_FITS,
    materials: FABRICS,
    glb: null,
    dimensions: { length: 0.7, ease: 0.034 },
    details: ["gola redonda canelada", "capuz", "bolso canguru", "punhos", "bainha canelada"],
    params: ["cor", "corte", "material", "gola"],
  },
  {
    id: "outer.cardigan",
    label: "Cardigan aberto com botões",
    region: "outer",
    kinds: ["cardigan"],
    fits: UPPER_FITS,
    materials: FABRICS,
    glb: null,
    dimensions: { length: 0.72, ease: 0.03 },
    details: ["botões", "punhos", "bainha canelada"],
    params: ["cor", "corte", "material"],
  },
  {
    id: "outer.tailored",
    label: "Blazer / casaco de alfaiataria",
    region: "outer",
    kinds: ["blazer", "formal_jacket"],
    fits: UPPER_FITS,
    materials: FABRICS,
    glb: null,
    dimensions: { length: 0.78, ease: 0.034 },
    details: ["lapelas", "botões", "bolsos", "costuras"],
    params: ["cor", "corte", "material"],
  },
  {
    id: "outer.jacket",
    label: "Blusão curto com fecho",
    region: "outer",
    kinds: ["leather_jacket", "jacket"],
    fits: UPPER_FITS,
    materials: [...FABRICS, ...LEATHERS, "denim"],
    glb: null,
    dimensions: { length: 0.68, ease: 0.036 },
    details: ["gola", "fecho de correr", "bolsos", "punhos"],
    params: ["cor", "corte", "material", "gola", "fecho"],
  },
  {
    id: "outer.coat",
    label: "Sobretudo comprido",
    region: "outer",
    kinds: ["coat"],
    fits: UPPER_FITS,
    materials: [...FABRICS, ...LEATHERS],
    glb: null,
    dimensions: { length: 1.02, ease: 0.04 },
    details: ["lapelas", "botões", "bolsos"],
    params: ["cor", "corte", "material"],
  },
  {
    id: "outer.waistcoat",
    label: "Colete",
    region: "outer",
    kinds: ["waistcoat"],
    fits: ["slim", "regular"],
    materials: FABRICS,
    glb: null,
    dimensions: { length: 0.62, ease: 0.018 },
    details: ["botões", "bolsos"],
    params: ["cor", "material"],
  },
  {
    id: "lower.tailored",
    label: "Calças de alfaiataria com vinco",
    region: "lower",
    kinds: ["formal_trousers", "tailored_trousers"],
    fits: LOWER_FITS,
    materials: FABRICS,
    glb: null,
    dimensions: { length: 1.02, ease: 0.02 },
    details: ["cós", "passadores", "braguilha", "bolsos", "vinco"],
    params: ["cor", "corte", "material"],
  },
  {
    id: "lower.chino",
    label: "Chinos",
    region: "lower",
    kinds: ["chinos", "casual_trousers"],
    fits: LOWER_FITS,
    materials: FABRICS,
    glb: null,
    dimensions: { length: 1.0, ease: 0.02 },
    details: ["cós", "passadores", "braguilha", "bolsos", "costuras"],
    params: ["cor", "corte", "material"],
  },
  {
    id: "lower.jeans",
    label: "Calças de ganga (5 bolsos)",
    region: "lower",
    kinds: ["jeans"],
    fits: LOWER_FITS,
    materials: ["denim", "cotton"],
    glb: null,
    dimensions: { length: 1.0, ease: 0.018 },
    details: ["cós", "passadores", "braguilha", "bolsos", "pespontos contrastantes"],
    params: ["cor", "corte"],
  },
  {
    id: "lower.cargo",
    label: "Calças cargo",
    region: "lower",
    kinds: ["cargo"],
    fits: LOWER_FITS,
    materials: FABRICS,
    glb: null,
    dimensions: { length: 1.0, ease: 0.03 },
    details: ["cós", "passadores", "bolsos laterais (cargo)", "bolsos"],
    params: ["cor", "corte", "material"],
  },
  {
    id: "lower.jogger",
    label: "Joggers / calças de treino",
    region: "lower",
    kinds: ["joggers", "sweatpants"],
    fits: LOWER_FITS,
    materials: FABRICS,
    glb: null,
    dimensions: { length: 0.98, ease: 0.03 },
    details: ["cós", "punho elástico", "bolsos"],
    params: ["cor", "corte", "material"],
  },
  {
    id: "lower.shorts",
    label: "Calções",
    region: "lower",
    kinds: ["shorts"],
    fits: LOWER_FITS,
    materials: [...FABRICS, "denim"],
    glb: null,
    dimensions: { length: 0.5, ease: 0.03 },
    details: ["cós", "passadores", "bolsos"],
    params: ["cor", "corte", "material"],
  },
  {
    id: "lower.skirt",
    label: "Saia",
    region: "lower",
    kinds: ["skirt"],
    fits: ["slim", "regular", "relaxed", "wide"],
    materials: [...FABRICS, "denim", ...LEATHERS],
    glb: null,
    dimensions: { length: 0.6, ease: 0.04 },
    details: ["cós"],
    params: ["cor", "corte", "material"],
  },
  {
    id: "feet.sneaker",
    label: "Sapatilha",
    region: "feet",
    kinds: ["sneakers"],
    fits: ["regular"],
    materials: [...LEATHERS, "canvas", "technical", "knit", "nylon", "polyester"],
    glb: null,
    dimensions: { length: 0.28, ease: 0 },
    details: ["sola", "atacadores", "biqueira"],
    params: ["cor", "material"],
  },
  {
    id: "feet.loafer",
    label: "Mocassim / loafer",
    region: "feet",
    kinds: ["loafers"],
    fits: ["regular"],
    materials: LEATHERS,
    glb: null,
    dimensions: { length: 0.28, ease: 0 },
    details: ["sola", "salto", "presilha (penny)", "costuras"],
    params: ["cor", "material"],
  },
  {
    id: "feet.laced",
    label: "Sapato de atacadores (Oxford/Derby)",
    region: "feet",
    kinds: ["oxford", "derby", "casual_shoes"],
    fits: ["regular"],
    materials: LEATHERS,
    glb: null,
    dimensions: { length: 0.29, ease: 0 },
    details: ["sola", "salto", "atacadores", "biqueira"],
    params: ["cor", "material"],
  },
  {
    id: "feet.boot",
    label: "Bota",
    region: "feet",
    kinds: ["boots"],
    fits: ["regular"],
    materials: [...LEATHERS, "technical"],
    glb: null,
    dimensions: { length: 0.29, ease: 0 },
    details: ["sola", "salto", "cano"],
    params: ["cor", "material"],
  },
  {
    id: "acc.belt",
    label: "Cinto",
    region: "accessory",
    kinds: ["belt"],
    fits: ["regular"],
    materials: [...LEATHERS, "canvas", "polyester"],
    glb: null,
    dimensions: { length: 0, ease: 0 },
    details: ["fivela"],
    params: ["cor", "material"],
  },
  {
    id: "acc.watch",
    label: "Relógio",
    region: "accessory",
    kinds: ["watch"],
    fits: ["regular"],
    materials: ["metal", ...LEATHERS],
    glb: null,
    dimensions: { length: 0, ease: 0 },
    details: ["mostrador"],
    params: ["cor"],
  },
  {
    id: "acc.sunglasses",
    label: "Óculos de sol",
    region: "accessory",
    kinds: ["sunglasses"],
    fits: ["regular"],
    materials: ["acetate", "metal"],
    glb: null,
    dimensions: { length: 0, ease: 0 },
    details: [],
    params: ["cor"],
  },
  {
    id: "acc.scarf",
    label: "Cachecol",
    region: "accessory",
    kinds: ["scarf"],
    fits: ["regular"],
    materials: FABRICS,
    glb: null,
    dimensions: { length: 0, ease: 0 },
    details: ["franjas"],
    params: ["cor", "material"],
  },
  {
    id: "acc.tie",
    label: "Gravata",
    region: "accessory",
    kinds: ["tie"],
    fits: ["regular"],
    materials: FABRICS,
    glb: null,
    dimensions: { length: 0, ease: 0 },
    details: [],
    params: ["cor", "material"],
  },
  {
    id: "acc.hat",
    label: "Chapéu / boné",
    region: "accessory",
    kinds: ["hat"],
    fits: ["regular"],
    materials: [...FABRICS, ...LEATHERS],
    glb: null,
    dimensions: { length: 0, ease: 0 },
    details: [],
    params: ["cor", "material"],
  },
  {
    id: "bag.hand",
    label: "Mala de mão",
    region: "bag",
    kinds: ["bag"],
    fits: ["regular"],
    materials: [...LEATHERS, ...FABRICS, "canvas"],
    glb: null,
    dimensions: { length: 0, ease: 0 },
    details: ["alça"],
    params: ["cor", "material"],
  },
];

export const TEMPLATE_BY_ID = Object.fromEntries(TEMPLATES.map((t) => [t.id, t])) as Record<
  string,
  GarmentTemplate
>;

export type RepresentationStatus = "verificado" | "aproximado" | "precisa_revisao";
export const STATUS_LABEL: Record<RepresentationStatus, string> = {
  verificado: "Verificado",
  aproximado: "Aproximado",
  precisa_revisao: "Precisa de revisão",
};

export type TemplateMatch = {
  template: GarmentTemplate;
  /** Estado automático: nunca «verificado» (isso só o administrador decide). */
  status: Exclude<RepresentationStatus, "verificado">;
  /** Porque é aproximado ou precisa de revisão, em linguagem simples. */
  notes: string[];
};

export function matchTemplate(profile: GarmentProfile): TemplateMatch {
  const exact = TEMPLATES.find((t) => t.kinds.includes(profile.kind));
  // Sem molde do tipo: o mais próximo da mesma zona, assinalado.
  const template = exact ?? TEMPLATES.find((t) => t.region === profile.region) ?? TEMPLATES[0]!;
  const notes: string[] = [];
  let review = false;
  if (!exact) {
    notes.push(`Sem molde próprio para este tipo: usado «${template.label}»`);
    review = true;
  }
  if (profile.confidence < LOW_CONFIDENCE) {
    notes.push(
      `Reconhecimento pouco seguro (${Math.round(profile.confidence * 100)}%): confirme o tipo de peça`,
    );
    review = true;
  }
  for (const c of profile.conflicts) {
    notes.push(c);
    review = true;
  }
  if (!template.fits.includes(profile.fit)) {
    notes.push(`O molde não tem o corte ${profile.fit}: usado o mais próximo`);
  }
  const incompatible = profile.materials.filter(
    (m) => !template.materials.includes(m) && m !== "knit",
  );
  if (incompatible.length && profile.materialSource !== "tipo") {
    notes.push(`Material pouco habitual para este molde: ${incompatible.join(", ")}`);
    review = true;
  }
  if (profile.fitEstimated)
    notes.push("Corte não indicado pelo fornecedor: usado o habitual deste tipo");
  if (profile.materialSource === "tipo")
    notes.push("Material não indicado: usado o habitual deste tipo");
  if (profile.materialSource === "desconhecido")
    notes.push("Material desconhecido: acabamento neutro");
  if (template.glb === null)
    notes.push("Geometria procedimental: padrões, logótipos e bordados não são reproduzidos");
  return { template, status: review ? "precisa_revisao" : "aproximado", notes };
}

/** Corte efetivo no molde (o mais próximo quando o molde não o suporta). */
export function templateFit(template: GarmentTemplate, fit: Fit): Fit {
  if (template.fits.includes(fit)) return fit;
  const near: Record<Fit, Fit[]> = {
    slim: ["regular"],
    regular: ["straight", "slim"],
    relaxed: ["regular", "wide"],
    oversized: ["relaxed", "regular"],
    straight: ["regular"],
    wide: ["relaxed", "regular"],
    tapered: ["slim", "regular"],
  };
  return near[fit].find((f) => template.fits.includes(f)) ?? template.fits[0] ?? "regular";
}
