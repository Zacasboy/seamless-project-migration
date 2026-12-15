/**
 * Medidas do manequim de montra (1,80 m) e moldes das peças derivados delas.
 *
 * Tudo é descrito por anéis elípticos ao longo de um eixo: o corpo e as peças partilham as mesmas
 * cotas, e cada peça é o corpo mais a folga do seu corte. É isto que mantém as peças agarradas ao
 * corpo durante a rotação e evita que flutuem ou atravessem o manequim.
 *
 * Coordenadas: metros. O grupo-raiz está na anca (y = 0 a 0,90 m do chão); +z é a frente.
 * Módulo puro (sem React/three) para poder ser testado.
 */
import type { Fit, GarmentKind, Neckline, SleeveLength } from "./classify";
import { lowerShape, upperShape } from "./materials";

/** Anel: cota y (ou z nos sapatos), semi-eixo lateral rx, semi-eixo frente-trás rz, desvio oz do centro. */
export type Ring = { y: number; rx: number; rz: number; oz?: number; ox?: number; gap?: number };

export const JOINTS = {
  hipRoot: 0.9,
  shoulder: { x: 0.188, y: 0.452 },
  hip: { x: 0.09, y: 0 },
  upperArm: 0.29,
  foreArm: 0.25,
  thigh: 0.44,
  shin: 0.42,
  neck: 0.6,
};

/** Tronco, da entreperna ao pescoço. */
export const TORSO: Ring[] = [
  { y: -0.085, rx: 0.03, rz: 0.03 },
  { y: -0.07, rx: 0.09, rz: 0.075 },
  { y: -0.035, rx: 0.15, rz: 0.104, oz: -0.004 },
  { y: 0.02, rx: 0.17, rz: 0.114, oz: -0.008 },
  { y: 0.08, rx: 0.166, rz: 0.108, oz: -0.004 },
  { y: 0.16, rx: 0.15, rz: 0.1 },
  { y: 0.24, rx: 0.156, rz: 0.106, oz: 0.004 },
  { y: 0.32, rx: 0.172, rz: 0.118, oz: 0.008 },
  { y: 0.39, rx: 0.18, rz: 0.12, oz: 0.008 },
  { y: 0.43, rx: 0.184, rz: 0.11, oz: 0.002 },
  { y: 0.46, rx: 0.178, rz: 0.098 },
  { y: 0.49, rx: 0.15, rz: 0.08 },
  { y: 0.515, rx: 0.105, rz: 0.066 },
  { y: 0.545, rx: 0.056, rz: 0.054 },
];

export const NECK: Ring[] = [
  { y: 0.535, rx: 0.054, rz: 0.052 },
  { y: 0.6, rx: 0.047, rz: 0.048, oz: 0.004 },
  { y: 0.64, rx: 0.046, rz: 0.048, oz: 0.008 },
];

/** Braço a partir do ombro (desce em -y). */
export const UPPER_ARM: Ring[] = [
  { y: 0.02, rx: 0.03, rz: 0.03 },
  { y: 0, rx: 0.052, rz: 0.054 },
  { y: -0.06, rx: 0.048, rz: 0.05 },
  { y: -0.15, rx: 0.042, rz: 0.044 },
  { y: -0.25, rx: 0.035, rz: 0.036 },
  { y: -0.29, rx: 0.032, rz: 0.033 },
];
export const FORE_ARM: Ring[] = [
  { y: 0.01, rx: 0.032, rz: 0.033 },
  { y: -0.05, rx: 0.036, rz: 0.035 },
  { y: -0.18, rx: 0.028, rz: 0.026 },
  { y: -0.24, rx: 0.024, rz: 0.02 },
  { y: -0.25, rx: 0.024, rz: 0.02 },
];

/** Perna a partir da anca (desce em -y). */
export const THIGH: Ring[] = [
  { y: 0.04, rx: 0.07, rz: 0.075 },
  { y: 0, rx: 0.088, rz: 0.094 },
  { y: -0.1, rx: 0.083, rz: 0.088 },
  { y: -0.25, rx: 0.068, rz: 0.072 },
  { y: -0.4, rx: 0.054, rz: 0.056 },
  { y: -0.44, rx: 0.05, rz: 0.052 },
];
export const SHIN: Ring[] = [
  { y: 0.01, rx: 0.05, rz: 0.052 },
  { y: -0.08, rx: 0.052, rz: 0.058, oz: -0.006 },
  { y: -0.16, rx: 0.05, rz: 0.055, oz: -0.008 },
  { y: -0.3, rx: 0.036, rz: 0.038 },
  { y: -0.4, rx: 0.03, rz: 0.032 },
  { y: -0.42, rx: 0.03, rz: 0.032 },
];

/** Raio do corpo numa cota (interpolação entre anéis). */
export function ringAt(rings: Ring[], y: number): Ring {
  const sorted = rings[0]!.y < rings[rings.length - 1]!.y ? rings : [...rings].reverse();
  if (y <= sorted[0]!.y) return { ...sorted[0]!, y };
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]!;
    const b = sorted[i]!;
    if (y <= b.y) {
      const k = (y - a.y) / (b.y - a.y || 1);
      const l = (u = 0, v = 0) => u + (v - u) * k;
      return { y, rx: l(a.rx, b.rx), rz: l(a.rz, b.rz), oz: l(a.oz, b.oz), ox: l(a.ox, b.ox) };
    }
  }
  return { ...sorted[sorted.length - 1]!, y };
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));

export type UpperPattern = {
  torso: Ring[];
  sleeveUpper: Ring[] | null;
  sleeveLower: Ring[] | null;
  /** Abertura da frente (rad) em cada anel do tronco já vem em ring.gap. */
  hemY: number;
  neckY: number;
  shoulderDrop: number;
  open: boolean;
};

const HEM: Partial<Record<GarmentKind, number>> = {
  tshirt: -0.04,
  polo: -0.04,
  formal_shirt: -0.06,
  casual_shirt: -0.06,
  sweater: -0.03,
  sweatshirt: -0.03,
  hoodie: -0.03,
  cardigan: -0.05,
  blazer: -0.13,
  formal_jacket: -0.13,
  leather_jacket: 0.02,
  jacket: 0.0,
  coat: -0.5,
  waistcoat: 0.06,
};

/** Peças abertas à frente: ângulo da abertura (rad) e cota do primeiro botão. */
const OPENING: Partial<Record<GarmentKind, { gap: number; v: number; buttonY: number }>> = {
  cardigan: { gap: 0.18, v: 1.1, buttonY: 0.3 },
  blazer: { gap: 0.12, v: 1.5, buttonY: 0.2 },
  formal_jacket: { gap: 0.12, v: 1.5, buttonY: 0.2 },
  coat: { gap: 0.1, v: 1.3, buttonY: 0.28 },
  waistcoat: { gap: 0.02, v: 1.4, buttonY: 0.26 },
};

export function openingOf(kind: GarmentKind) {
  return OPENING[kind] ?? null;
}

/**
 * Molde do tronco e das mangas de uma peça de cima.
 * `layer` afasta cada camada da anterior (camisa → camisola → casaco).
 */
export function upperPattern(opts: {
  kind: GarmentKind;
  fit: Fit;
  sleeve: SleeveLength;
  neckline: Neckline;
  layer: 0 | 1 | 2;
  tucked: boolean;
}): UpperPattern {
  const shape = upperShape(opts.fit);
  const layerEase = opts.layer * 0.012;
  const hemBase = HEM[opts.kind] ?? -0.04;
  const hemY = opts.tucked ? 0.1 : hemBase - shape.hemExtra;
  const opening = OPENING[opts.kind];
  const neckY = opts.neckline === "v" || opts.neckline === "lapel" ? 0.535 : 0.548;

  // Cotas do molde: as do corpo entre a bainha e o pescoço, mais a bainha (que pode descer abaixo da anca).
  const ys = [
    hemY,
    ...TORSO.map((r) => r.y).filter((y) => y > hemY + 0.01 && y < neckY - 0.004),
    neckY,
  ];
  // Abaixo da entreperna (sobretudo, blazer comprido) a peça cai a direito.
  const chest = ringAt(TORSO, 0.39);
  const chestRx = chest.rx + shape.chest + layerEase;
  const chestRz = chest.rz + shape.chest + layerEase;
  const torso: Ring[] = ys.map((y) => {
    const body = y < -0.035 ? { ...ringAt(TORSO, -0.035), y } : ringAt(TORSO, y);
    const isUpper = y >= 0.3;
    const ease = (isUpper ? shape.chest : shape.waist) + layerEase;
    let rx = body.rx + ease;
    let rz = body.rz + ease;
    if (!isUpper) {
      rx = lerp(rx, Math.max(rx, chestRx), shape.straight);
      rz = lerp(rz, Math.max(rz, chestRz * 0.96), shape.straight);
    }
    // Ombro: o oversized alarga a linha do ombro.
    if (y > 0.42 && y < 0.5) rx += shape.shoulderDrop * 0.5;
    // Por fora das calças: abaixo da cintura a peça tem folga para o cós e a bacia das calças.
    // Só a folga que falta para passar por cima das calças mais largas (sem criar barriga nem anca).
    if (!opts.tucked && y < 0.21) {
      const k = clamp01((0.21 - y) / 0.05);
      // Na anca as pernas das calças (coxas) também ocupam espaço: mais folga abaixo de y = 0,08.
      const need = 0.027 * k + 0.014 * clamp01((0.08 - y) / 0.06);
      rx = Math.max(rx, body.rx + need + layerEase);
      rz = Math.max(rz, body.rz + need * 0.6 + layerEase);
    }
    // Pescoço: a gola fica encostada mas sem tocar.
    if (y >= neckY - 0.001) {
      rx = (opts.neckline === "stand" || opts.neckline === "half_zip" ? 0.06 : 0.066) + layerEase;
      rz = rx - 0.004;
    }
    // Sobretudo: abre ligeiramente para as pernas.
    if (y < -0.1) {
      const k = clamp01((-0.1 - y) / 0.4);
      rx += 0.03 * k;
      rz += 0.05 * k;
    }
    let gap = 0;
    if (opening) {
      gap = opening.gap;
      if (y > opening.buttonY)
        gap += opening.v * clamp01((y - opening.buttonY) / (neckY - opening.buttonY));
    } else if (opts.neckline === "v") {
      gap = 0.9 * clamp01((y - 0.36) / (neckY - 0.36));
    }
    return { y, rx, rz, oz: body.oz ?? 0, gap };
  });

  // Mangas: mesmas cotas do braço, mais folga do corte e da camada.
  let sleeveUpper: Ring[] | null = null;
  let sleeveLower: Ring[] | null = null;
  if (opts.sleeve !== "none") {
    const top = shape.sleeveTop + layerEase;
    const wrist = shape.sleeveWrist + layerEase;
    const end = opts.sleeve === "short" ? -0.13 - shape.shoulderDrop * 0.6 : -0.3;
    sleeveUpper = UPPER_ARM.filter((r) => r.y >= end - 0.001).map((r) => {
      const k = clamp01(-r.y / 0.3);
      const e = lerp(top, (top + wrist) / 2, k) + (r.y > -0.01 ? shape.shoulderDrop * 0.4 : 0);
      return { y: r.y, rx: r.rx + e, rz: r.rz + e };
    });
    if (opts.sleeve === "short") {
      const last = ringAt(UPPER_ARM, end);
      // Manga curta: boca da manga larga, como numa T-shirt verdadeira.
      sleeveUpper.push({ y: end, rx: last.rx + top + 0.012, rz: last.rz + top + 0.012 });
    } else {
      // Manga comprida: o comprimento acaba no pulso (punho tratado à parte).
      sleeveLower = FORE_ARM.filter((r) => r.y > -0.235).map((r) => {
        const k = clamp01(-r.y / 0.24);
        const e = lerp((top + wrist) / 2, wrist, k);
        return { y: r.y, rx: r.rx + e, rz: r.rz + e };
      });
      const w = ringAt(FORE_ARM, -0.235);
      sleeveLower.push({ y: -0.235, rx: w.rx + wrist, rz: w.rz + wrist });
    }
  }
  return {
    torso,
    sleeveUpper,
    sleeveLower,
    hemY,
    neckY,
    shoulderDrop: shape.shoulderDrop,
    open: !!opening,
  };
}

export type LowerPattern = {
  /** Bacia e cós (no grupo-raiz). */
  seat: Ring[];
  /** Coxa (no grupo da anca) e perna (no grupo do joelho); null nos calções/saias. */
  thigh: Ring[] | null;
  shin: Ring[] | null;
  /** Saia: anéis no grupo-raiz até à bainha. */
  skirt: Ring[] | null;
  waistY: number;
  hemY: number;
};

export function lowerPattern(opts: { kind: GarmentKind; fit: Fit }): LowerPattern {
  const shape = lowerShape(opts.fit);
  const waistY = opts.kind === "joggers" || opts.kind === "sweatpants" ? 0.15 : 0.165;
  const seatYs = [waistY, 0.08, 0.02, -0.035, -0.07, -0.088];
  const seat: Ring[] = seatYs.map((y) => {
    const b = ringAt(TORSO, y);
    const e = y >= waistY - 0.001 ? 0.008 : shape.seat;
    return { y, rx: b.rx + e, rz: b.rz + e, oz: b.oz ?? 0 };
  });
  seat[seat.length - 1] = { y: -0.09, rx: 0.06, rz: 0.05 };

  if (opts.kind === "skirt") {
    const flare =
      opts.fit === "wide" || opts.fit === "relaxed" ? 0.09 : opts.fit === "slim" ? 0.0 : 0.04;
    const hip = ringAt(TORSO, 0.02);
    const skirt: Ring[] = [waistY, 0.08, 0.02, -0.15, -0.35].map((y) => {
      const b = y > -0.035 ? ringAt(TORSO, y) : hip;
      const k = clamp01((0.02 - y) / 0.37);
      return { y, rx: b.rx + 0.012 + flare * k, rz: b.rz + 0.016 + flare * k, oz: b.oz ?? 0 };
    });
    return { seat: [], thigh: null, shin: null, skirt, waistY, hemY: -0.35 };
  }

  const short = opts.kind === "shorts";
  const thighEnd = short ? -0.25 : -0.44;
  const thigh: Ring[] = [0.05, 0, -0.1, -0.25, -0.4, -0.44]
    .filter((y) => y >= thighEnd - 0.001)
    .map((y) => {
      const b = ringAt(THIGH, y);
      const k = clamp01(-y / 0.44);
      const rx = Math.max(b.rx + 0.008, lerp(shape.thigh[0], shape.knee[0], k));
      const rz = Math.max(b.rz + 0.008, lerp(shape.thigh[1], shape.knee[1], k));
      // Calções: boca da perna mais larga.
      return short && y <= thighEnd + 0.001 ? { y, rx: rx + 0.012, rz: rz + 0.014 } : { y, rx, rz };
    });
  const hemY = -0.405;
  const shin: Ring[] | null = short
    ? null
    : [0.01, -0.08, -0.16, -0.3, hemY].map((y) => {
        const b = ringAt(SHIN, y);
        const k = clamp01(-y / -hemY);
        const rx = Math.max(b.rx + 0.008, lerp(shape.knee[0], shape.hem[0], k));
        const rz = Math.max(b.rz + 0.008, lerp(shape.knee[1], shape.hem[1], k));
        return { y, rx, rz, oz: k * 0.006 };
      });
  return { seat, thigh, shin, skirt: null, waistY, hemY: short ? thighEnd : hemY };
}
