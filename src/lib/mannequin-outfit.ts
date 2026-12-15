/**
 * Que peças do conjunto vão para o manequim 3D, e com que cor.
 * Módulo puro (sem React/three) para poder ser testado.
 */
import { FAMILY_INFO, familyOf } from "./color-palettes";
import type { Role } from "./outfits";

export type GarmentPiece = {
  role: Role;
  title: string;
  color?: string | null | undefined;
  image?: string | null | undefined;
};

export type Garment = {
  title: string;
  /** Cor da peça: do nome da cor escolhida; sem nome conhecido fica null e é lida da fotografia. */
  hex: string | null;
  image: string | null;
};

/** Uma peça por zona do corpo: a primeira de cada papel no conjunto. */
export type MannequinOutfit = Partial<Record<Role, Garment>>;

/** Zonas que o manequim sabe vestir. Acessórios (cintos, lenços, bijutaria…) não são desenhados. */
export const DRESSABLE: Role[] = ["cima", "camada", "calcas", "calcado", "mala"];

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

export function dressMannequin(pieces: GarmentPiece[]): {
  outfit: MannequinOutfit;
  skipped: GarmentPiece[];
} {
  const outfit: MannequinOutfit = {};
  const skipped: GarmentPiece[] = [];
  for (const p of pieces) {
    if (!DRESSABLE.includes(p.role) || outfit[p.role]) {
      skipped.push(p);
      continue;
    }
    outfit[p.role] = { title: p.title, hex: colorHex(p.color), image: p.image ?? null };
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
