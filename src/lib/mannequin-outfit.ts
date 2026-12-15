/**
 * Que peças do conjunto vão para o manequim 3D, com que molde, corte, material e cor.
 * Só entram as peças escolhidas para o conjunto: nada é inventado para «completar» o visual.
 * Módulo puro (sem React/three) para poder ser testado.
 */
import { FAMILY_INFO, familyOf } from "./color-palettes";
import type { Role } from "./outfits";
import {
  KIND_LAYER,
  KIND_REGION,
  classifyGarment,
  type Fit,
  type GarmentKind,
  type GarmentProfile,
  type Material,
} from "./garment/classify";
import { matchTemplate, templateFit, type TemplateMatch } from "./garment/registry";

export type GarmentPiece = {
  productId?: string | undefined;
  role: Role;
  title: string;
  color?: string | null | undefined;
  image?: string | null | undefined;
  category?: string | null | undefined;
  garment_type?: string | null | undefined;
  description?: string | null | undefined;
  /** Correção manual do administrador (revisão da peça). */
  override?: GarmentOverride | null | undefined;
};

export type GarmentOverride = {
  kind?: GarmentKind | null | undefined;
  fit?: Fit | null | undefined;
  material?: Material | null | undefined;
};

/** Zonas do manequim. Tronco por camadas: base (camisa) → meio (camisola) → fora (casaco). */
export type Slot =
  | "base"
  | "mid"
  | "outer"
  | "lower"
  | "feet"
  | "bag"
  | "belt"
  | "watch"
  | "scarf"
  | "tie"
  | "hat"
  | "sunglasses";
export const SLOT_ORDER: Slot[] = [
  "base",
  "mid",
  "outer",
  "lower",
  "feet",
  "belt",
  "tie",
  "scarf",
  "watch",
  "hat",
  "sunglasses",
  "bag",
];

export type Garment = {
  productId?: string | undefined;
  title: string;
  /** Cor da peça: do nome da cor escolhida; sem nome conhecido fica null e é lida da fotografia. */
  hex: string | null;
  image: string | null;
  profile: GarmentProfile;
  match: TemplateMatch;
  /** Corte efetivo no molde. */
  fit: Fit;
  slot: Slot;
};

export type MannequinOutfit = Partial<Record<Slot, Garment>>;

export const ROLE_PART: Record<Role, string> = {
  cima: "parte de cima",
  camada: "casaco",
  calcas: "calças/saia",
  calcado: "calçado",
  mala: "mala",
  acessorio: "acessório",
};

export function colorHex(color: string | null | undefined): string | null {
  const fam = familyOf(color);
  return fam === "outra" ? null : FAMILY_INFO[fam].hex;
}

export function profileFor(p: GarmentPiece): GarmentProfile {
  const auto = classifyGarment(p);
  const o = p.override;
  if (!o) return auto;
  const kind = o.kind ?? auto.kind;
  const changedKind = kind !== auto.kind;
  return {
    ...auto,
    kind,
    region: KIND_REGION[kind],
    layer: KIND_LAYER[kind],
    // Confirmado à mão: deixa de haver dúvida sobre o tipo.
    confidence: o.kind ? 1 : auto.confidence,
    conflicts: o.kind ? [] : auto.conflicts,
    fit: o.fit ?? auto.fit,
    fitEstimated: o.fit ? false : auto.fitEstimated,
    materials: o.material ? [o.material] : auto.materials,
    materialSource: o.material ? "fabricante" : auto.materialSource,
    evidence: [
      ...auto.evidence,
      ...(changedKind ? ["Tipo corrigido pelo administrador"] : []),
      ...(o.fit ? ["Corte corrigido pelo administrador"] : []),
      ...(o.material ? ["Material confirmado pelo administrador"] : []),
    ],
  };
}

function slotsFor(profile: GarmentProfile): Slot[] {
  switch (profile.region) {
    case "upper":
    case "outer": {
      const layer = profile.layer ?? "base";
      // Peças abertas à frente (cardigan, colete) podem subir para a camada de fora se a do meio estiver ocupada.
      if (layer === "mid" && (profile.kind === "cardigan" || profile.kind === "waistcoat"))
        return ["mid", "outer"];
      if (layer === "mid") return ["mid"];
      if (layer === "outer") return ["outer"];
      return ["base"];
    }
    case "lower":
      return ["lower"];
    case "feet":
      return ["feet"];
    case "bag":
      return ["bag"];
    case "accessory":
      return [profile.kind as Slot];
  }
}

export function dressMannequin(pieces: GarmentPiece[]): {
  outfit: MannequinOutfit;
  skipped: (GarmentPiece & { reason: string })[];
} {
  const outfit: MannequinOutfit = {};
  const skipped: (GarmentPiece & { reason: string })[] = [];
  for (const p of pieces) {
    const profile = profileFor(p);
    const slot = slotsFor(profile).find((s) => !outfit[s]);
    if (!slot) {
      skipped.push({ ...p, reason: "zona já ocupada por outra peça do conjunto" });
      continue;
    }
    const match = matchTemplate(profile);
    outfit[slot] = {
      productId: p.productId,
      title: p.title,
      hex: colorHex(p.color),
      image: p.image ?? null,
      profile,
      match,
      fit: templateFit(match.template, profile.fit),
      slot,
    };
  }
  return { outfit, skipped };
}

/**
 * Cor dominante de uma fotografia já reduzida (RGBA). Ignora transparência (recortes)
 * e o fundo branco das fotos de fornecedor; se quase tudo for branco, a peça é branca.
 */
export function dominantHex(rgba: ArrayLike<number>): string | null {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  let solid = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3]! < 128) continue;
    solid++;
    const pr = rgba[i]!;
    const pg = rgba[i + 1]!;
    const pb = rgba[i + 2]!;
    if (pr > 238 && pg > 238 && pb > 238) continue;
    r += pr;
    g += pg;
    b += pb;
    n++;
  }
  if (!solid) return null;
  if (n < solid * 0.08) return "#f4f4f2";
  const hex = (v: number) =>
    Math.round(v / n)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}
