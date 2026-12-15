/**
 * Material físico (PBR) de cada tecido e medidas de cada corte.
 * Os valores alimentam o MeshPhysicalMaterial do visualizador; as texturas (relevo do tecido)
 * são geradas no navegador a partir do `pattern`.
 *
 * Módulo puro (sem React/three) para poder ser testado.
 */
import type { Fit, Material } from "./classify";

/** Relevo do tecido, desenhado como mapa de normais + oclusão. */
export type Weave =
  "plain" | "twill" | "rib" | "grain" | "nap" | "slub" | "fine" | "smooth" | "felt";

export type PbrPreset = {
  roughness: number;
  metalness: number;
  /** Brilho aveludado das fibras (0 = nenhum). */
  sheen: number;
  sheenRoughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  weave: Weave;
  normalScale: number;
  /** Repetições do padrão por metro de tecido. */
  density: number;
  aoIntensity: number;
  /** Espessura visual do tecido (m), usada nas golas, punhos e bainhas. */
  thickness: number;
};

export const PBR: Record<Material, PbrPreset> = {
  cotton: {
    roughness: 0.88,
    metalness: 0,
    sheen: 0.25,
    sheenRoughness: 0.8,
    clearcoat: 0,
    clearcoatRoughness: 0,
    weave: "plain",
    normalScale: 0.35,
    density: 22,
    aoIntensity: 0.35,
    thickness: 0.004,
  },
  wool: {
    roughness: 0.94,
    metalness: 0,
    sheen: 0.55,
    sheenRoughness: 0.7,
    clearcoat: 0,
    clearcoatRoughness: 0,
    weave: "felt",
    normalScale: 0.45,
    density: 14,
    aoIntensity: 0.4,
    thickness: 0.006,
  },
  cashmere: {
    roughness: 0.96,
    metalness: 0,
    sheen: 0.75,
    sheenRoughness: 0.55,
    clearcoat: 0,
    clearcoatRoughness: 0,
    weave: "felt",
    normalScale: 0.25,
    density: 12,
    aoIntensity: 0.3,
    thickness: 0.006,
  },
  linen: {
    roughness: 0.9,
    metalness: 0,
    sheen: 0.15,
    sheenRoughness: 0.9,
    clearcoat: 0,
    clearcoatRoughness: 0,
    weave: "slub",
    normalScale: 0.6,
    density: 10,
    aoIntensity: 0.4,
    thickness: 0.004,
  },
  denim: {
    roughness: 0.86,
    metalness: 0,
    sheen: 0.1,
    sheenRoughness: 0.9,
    clearcoat: 0,
    clearcoatRoughness: 0,
    weave: "twill",
    normalScale: 0.8,
    density: 26,
    aoIntensity: 0.55,
    thickness: 0.005,
  },
  leather: {
    roughness: 0.42,
    metalness: 0,
    sheen: 0,
    sheenRoughness: 0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.45,
    weave: "grain",
    normalScale: 0.5,
    density: 8,
    aoIntensity: 0.3,
    thickness: 0.006,
  },
  faux_leather: {
    roughness: 0.34,
    metalness: 0,
    sheen: 0,
    sheenRoughness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.3,
    weave: "grain",
    normalScale: 0.3,
    density: 10,
    aoIntensity: 0.25,
    thickness: 0.005,
  },
  suede: {
    roughness: 1,
    metalness: 0,
    sheen: 0.8,
    sheenRoughness: 0.45,
    clearcoat: 0,
    clearcoatRoughness: 0,
    weave: "nap",
    normalScale: 0.35,
    density: 9,
    aoIntensity: 0.35,
    thickness: 0.005,
  },
  polyester: {
    roughness: 0.62,
    metalness: 0,
    sheen: 0.2,
    sheenRoughness: 0.5,
    clearcoat: 0.05,
    clearcoatRoughness: 0.6,
    weave: "fine",
    normalScale: 0.2,
    density: 30,
    aoIntensity: 0.25,
    thickness: 0.004,
  },
  satin: {
    roughness: 0.28,
    metalness: 0,
    sheen: 0.6,
    sheenRoughness: 0.25,
    clearcoat: 0.2,
    clearcoatRoughness: 0.2,
    weave: "smooth",
    normalScale: 0.1,
    density: 30,
    aoIntensity: 0.15,
    thickness: 0.003,
  },
  nylon: {
    roughness: 0.5,
    metalness: 0,
    sheen: 0.2,
    sheenRoughness: 0.4,
    clearcoat: 0.15,
    clearcoatRoughness: 0.4,
    weave: "fine",
    normalScale: 0.25,
    density: 30,
    aoIntensity: 0.25,
    thickness: 0.004,
  },
  knit: {
    roughness: 0.95,
    metalness: 0,
    sheen: 0.45,
    sheenRoughness: 0.7,
    clearcoat: 0,
    clearcoatRoughness: 0,
    weave: "rib",
    normalScale: 1,
    density: 16,
    aoIntensity: 0.6,
    thickness: 0.008,
  },
  technical: {
    roughness: 0.55,
    metalness: 0,
    sheen: 0.1,
    sheenRoughness: 0.5,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
    weave: "fine",
    normalScale: 0.2,
    density: 24,
    aoIntensity: 0.25,
    thickness: 0.005,
  },
  canvas: {
    roughness: 0.9,
    metalness: 0,
    sheen: 0.1,
    sheenRoughness: 0.9,
    clearcoat: 0,
    clearcoatRoughness: 0,
    weave: "plain",
    normalScale: 0.6,
    density: 18,
    aoIntensity: 0.4,
    thickness: 0.005,
  },
  metal: {
    roughness: 0.25,
    metalness: 1,
    sheen: 0,
    sheenRoughness: 0,
    clearcoat: 0,
    clearcoatRoughness: 0,
    weave: "smooth",
    normalScale: 0,
    density: 1,
    aoIntensity: 0,
    thickness: 0.002,
  },
  acetate: {
    roughness: 0.2,
    metalness: 0,
    sheen: 0,
    sheenRoughness: 0,
    clearcoat: 0.8,
    clearcoatRoughness: 0.1,
    weave: "smooth",
    normalScale: 0,
    density: 1,
    aoIntensity: 0,
    thickness: 0.003,
  },
};

/** Acabamento neutro quando o material é desconhecido (assinalado no painel). */
export const NEUTRAL_PBR: PbrPreset = { ...PBR.cotton, weave: "fine", normalScale: 0.15 };

export function pbrFor(material: Material | null | undefined): PbrPreset {
  return material ? PBR[material] : NEUTRAL_PBR;
}

/**
 * Folgas de cada corte (metros, somadas ao corpo).
 * A forma muda mesmo: cintura marcada no slim, linha reta no relaxed, ombro descaído no oversized,
 * perna estreita no tapered, larga e reta no wide-leg.
 */
export type UpperShape = {
  chest: number;
  waist: number;
  /** 0 = segue a cintura do corpo, 1 = cai a direito desde o peito. */
  straight: number;
  sleeveTop: number;
  sleeveWrist: number;
  /** Quanto a costura do ombro desce pelo braço (m). */
  shoulderDrop: number;
  /** Comprimento extra abaixo da anca (m). */
  hemExtra: number;
};

export const UPPER_FIT: Record<"slim" | "regular" | "relaxed" | "oversized", UpperShape> = {
  slim: {
    chest: 0.01,
    waist: 0.006,
    straight: 0,
    sleeveTop: 0.008,
    sleeveWrist: 0.006,
    shoulderDrop: 0,
    hemExtra: 0,
  },
  regular: {
    chest: 0.02,
    waist: 0.022,
    straight: 0.45,
    sleeveTop: 0.015,
    sleeveWrist: 0.012,
    shoulderDrop: 0,
    hemExtra: 0.01,
  },
  relaxed: {
    chest: 0.032,
    waist: 0.042,
    straight: 0.85,
    sleeveTop: 0.024,
    sleeveWrist: 0.018,
    shoulderDrop: 0.025,
    hemExtra: 0.03,
  },
  oversized: {
    chest: 0.048,
    waist: 0.06,
    straight: 1,
    sleeveTop: 0.034,
    sleeveWrist: 0.024,
    shoulderDrop: 0.06,
    hemExtra: 0.06,
  },
};

export type LowerShape = {
  /** Raio lateral (x) e frente-trás (z) da perna da calça na coxa, joelho e bainha. */
  thigh: [number, number];
  knee: [number, number];
  hem: [number, number];
  seat: number;
};

export const LOWER_FIT: Record<
  "slim" | "regular" | "straight" | "relaxed" | "wide" | "tapered",
  LowerShape
> = {
  slim: { thigh: [0.092, 0.088], knee: [0.064, 0.064], hem: [0.05, 0.052], seat: 0.008 },
  regular: { thigh: [0.098, 0.094], knee: [0.072, 0.072], hem: [0.06, 0.062], seat: 0.014 },
  straight: { thigh: [0.098, 0.094], knee: [0.076, 0.076], hem: [0.074, 0.076], seat: 0.014 },
  relaxed: { thigh: [0.106, 0.104], knee: [0.086, 0.088], hem: [0.08, 0.084], seat: 0.022 },
  wide: { thigh: [0.104, 0.104], knee: [0.088, 0.1], hem: [0.088, 0.118], seat: 0.02 },
  tapered: { thigh: [0.1, 0.096], knee: [0.07, 0.07], hem: [0.046, 0.048], seat: 0.016 },
};

export function upperShape(fit: Fit): UpperShape {
  if (fit === "slim" || fit === "regular" || fit === "relaxed" || fit === "oversized")
    return UPPER_FIT[fit];
  if (fit === "wide") return UPPER_FIT.relaxed;
  return UPPER_FIT.regular;
}

export function lowerShape(fit: Fit): LowerShape {
  if (fit === "oversized") return LOWER_FIT.relaxed;
  return LOWER_FIT[fit];
}
