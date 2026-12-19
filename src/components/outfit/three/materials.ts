import {
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshPhysicalMaterial,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
  type Texture,
} from "three";
import type { Material } from "@/lib/garment/classify";
import { pbrFor, type PbrPreset, type Weave } from "@/lib/garment/materials";

/**
 * Texturas de tecido geradas no navegador (sem ficheiros a descarregar): relevo (mapa de normais),
 * oclusão nas reentrâncias e ligeira variação de cor. Cada padrão é calculado uma vez e partilhado.
 */
const SIZE = 128;

function hash(x: number, y: number, seed: number) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Ruído de valor periódico (repete sem costura). */
function noise(u: number, v: number, cells: number, seed: number) {
  const x = u * cells;
  const y = v * cells;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const w = (a: number) => ((a % cells) + cells) % cells;
  const s = (t: number) => t * t * (3 - 2 * t);
  const a = hash(w(x0), w(y0), seed);
  const b = hash(w(x0 + 1), w(y0), seed);
  const c = hash(w(x0), w(y0 + 1), seed);
  const d = hash(w(x0 + 1), w(y0 + 1), seed);
  return a + (b - a) * s(fx) + (c - a) * s(fy) + (a - b - c + d) * s(fx) * s(fy);
}

function fbm(u: number, v: number, base: number, seed: number) {
  return (
    noise(u, v, base, seed) * 0.55 +
    noise(u, v, base * 2, seed + 1) * 0.3 +
    noise(u, v, base * 4, seed + 2) * 0.15
  );
}

const TAU = Math.PI * 2;

function height(w: Weave, u: number, v: number): number {
  switch (w) {
    case "plain": {
      const a = Math.sin(u * TAU * 16);
      const b = Math.sin(v * TAU * 16);
      return (
        0.5 + 0.25 * a * Math.sign(b) + 0.25 * b * -Math.sign(a) * 0.6 + 0.1 * noise(u, v, 32, 3)
      );
    }
    case "twill": {
      // Diagonal de sarja 3/1 típica da ganga.
      const d = (u * 24 + v * 24) % 1;
      const ridge = Math.pow(Math.sin(d * Math.PI), 1.6);
      return 0.15 + 0.7 * ridge + 0.15 * noise(u, v, 48, 5);
    }
    case "rib": {
      // Malha jersey: colunas de pontos em V.
      const col = u * 12;
      const fu = col - Math.floor(col);
      const row = v * 20 + (Math.floor(col) % 2) * 0.5;
      const fv = row - Math.floor(row);
      const vShape = 1 - Math.abs(fu - 0.5) * 2;
      const loop = Math.sin(Math.PI * Math.min(1, Math.abs(fu - 0.5) * 2 + fv * 0.6));
      return 0.2 + 0.5 * Math.pow(vShape, 0.7) * 0.6 + 0.4 * loop * 0.5 + 0.08 * noise(u, v, 32, 7);
    }
    case "grain": {
      const n = fbm(u, v, 16, 11);
      const pores = noise(u, v, 64, 12) > 0.82 ? -0.25 : 0;
      return 0.35 + 0.55 * Math.pow(n, 1.4) + pores;
    }
    case "nap":
      return 0.4 + 0.45 * fbm(u, v, 8, 21) + 0.1 * noise(u, v, 64, 22);
    case "slub": {
      const thread = Math.sin(v * TAU * 18);
      const thick = 0.5 + 0.5 * noise(u * 0.25, v, 18, 31);
      return 0.45 + 0.35 * thread * thick + 0.2 * noise(u, v, 40, 32) * Math.sin(u * TAU * 22);
    }
    case "fine":
      return (
        0.5 + 0.12 * Math.sin(u * TAU * 32) * Math.sin(v * TAU * 32) + 0.08 * noise(u, v, 32, 41)
      );
    case "felt":
      return 0.4 + 0.5 * fbm(u, v, 12, 51);
    case "smooth":
      return 0.5;
  }
}

type WeaveMaps = { normal: DataTexture; detail: DataTexture };
const cache = new Map<Weave, WeaveMaps>();

function weaveMaps(w: Weave): WeaveMaps {
  const hit = cache.get(w);
  if (hit) return hit;
  const h = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) h[y * SIZE + x] = height(w, x / SIZE, y / SIZE);
  const normal = new Uint8Array(new ArrayBuffer(SIZE * SIZE * 4));
  const detail = new Uint8Array(new ArrayBuffer(SIZE * SIZE * 4));
  // Contraste da cor: a ganga mostra a trama clara; nos outros tecidos é quase impercetível.
  const contrast = w === "twill" ? 0.3 : w === "rib" ? 0.16 : w === "slub" ? 0.12 : 0.07;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const at = (i: number, j: number) => h[((j + SIZE) % SIZE) * SIZE + ((i + SIZE) % SIZE)]!;
      const dx = (at(x + 1, y) - at(x - 1, y)) * 2.5;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 2.5;
      const l = Math.hypot(dx, dy, 1);
      const k = (y * SIZE + x) * 4;
      normal[k] = Math.round(((-dx / l) * 0.5 + 0.5) * 255);
      normal[k + 1] = Math.round(((-dy / l) * 0.5 + 0.5) * 255);
      normal[k + 2] = Math.round((1 / l) * 0.5 * 255 + 127);
      normal[k + 3] = 255;
      const hv = Math.max(0, Math.min(1, h[y * SIZE + x]!));
      const c = Math.round((1 - contrast + contrast * hv) * 255);
      detail[k] = detail[k + 1] = detail[k + 2] = c;
      detail[k + 3] = 255;
    }
  }
  const mk = (data: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new DataTexture(data, SIZE, SIZE, RGBAFormat);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const maps = { normal: mk(normal, false), detail: mk(detail, true) };
  cache.set(w, maps);
  return maps;
}

function repeated(t: Texture, density: number): Texture {
  const c = t.clone();
  c.repeat.set(density, density);
  c.needsUpdate = true;
  return c;
}

const materials = new Map<string, MeshPhysicalMaterial>();

/** Material físico de um tecido numa cor. Partilhado entre peças iguais; não é descartado à mão. */
export function fabricMaterial(
  hex: string,
  material: Material | null | undefined,
  opts: { variant?: "rib" | "stitch" | "sole" | "lining" } = {},
): MeshPhysicalMaterial {
  const key = `${hex}|${material ?? "?"}|${opts.variant ?? ""}`;
  const hit = materials.get(key);
  if (hit) return hit;
  let preset: PbrPreset = pbrFor(material);
  if (opts.variant === "rib") preset = { ...pbrFor("knit"), density: 22 };
  if (opts.variant === "sole")
    preset = {
      ...pbrFor("leather"),
      roughness: 0.7,
      clearcoat: 0,
      weave: "fine",
      normalScale: 0.2,
    };
  const color = new Color(hex);
  if (opts.variant === "lining") color.multiplyScalar(0.55);
  const m = new MeshPhysicalMaterial({
    color,
    roughness: preset.roughness,
    metalness: preset.metalness,
    sheen: preset.sheen,
    sheenRoughness: preset.sheenRoughness,
    sheenColor: color.clone().lerp(new Color("#ffffff"), 0.15),
    clearcoat: preset.clearcoat,
    clearcoatRoughness: preset.clearcoatRoughness,
    side: DoubleSide,
  });
  if (preset.weave !== "smooth" && preset.normalScale > 0) {
    const maps = weaveMaps(preset.weave);
    m.normalMap = repeated(maps.normal, preset.density);
    m.normalScale = new Vector2(preset.normalScale, preset.normalScale);
    m.map = repeated(maps.detail, preset.density);
    m.aoMap = repeated(maps.detail, preset.density);
    m.aoMapIntensity = preset.aoIntensity;
  }
  materials.set(key, m);
  return m;
}

/** Linha de costura/pesponto: mesma cor um pouco mais clara, ou contrastante (ganga). */
export function stitchMaterial(hex: string): MeshPhysicalMaterial {
  const key = `stitch|${hex}`;
  const hit = materials.get(key);
  if (hit) return hit;
  const m = new MeshPhysicalMaterial({ color: new Color(hex), roughness: 0.8, side: DoubleSide });
  materials.set(key, m);
  return m;
}

export function metalMaterial(hex = "#b9b4aa"): MeshPhysicalMaterial {
  const key = `metal|${hex}`;
  const hit = materials.get(key);
  if (hit) return hit;
  const m = new MeshPhysicalMaterial({ color: new Color(hex), roughness: 0.28, metalness: 1 });
  materials.set(key, m);
  return m;
}

export function plainMaterial(hex: string, roughness = 0.5, clearcoat = 0): MeshPhysicalMaterial {
  const key = `plain|${hex}|${roughness}|${clearcoat}`;
  const hit = materials.get(key);
  if (hit) return hit;
  const m = new MeshPhysicalMaterial({
    color: new Color(hex),
    roughness,
    clearcoat,
    clearcoatRoughness: 0.4,
    side: DoubleSide,
  });
  materials.set(key, m);
  return m;
}

/** Ajusta a luminosidade de uma cor (para costuras, solas e golas). */
export function shade(hex: string, k: number): string {
  const c = new Color(hex);
  if (k >= 0) c.lerp(new Color("#ffffff"), k);
  else c.multiplyScalar(1 + k);
  return `#${c.getHexString()}`;
}
