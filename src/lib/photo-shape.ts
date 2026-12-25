import { photoUrl, showOriginal } from "@/lib/images";

/**
 * Leitura rápida de uma fotografia, para que a mesma peça noutra cor apareça no mesmo sítio e do
 * mesmo tamanho. Nada é recolorido nem deformado: só se muda a escala e a posição da fotografia real.
 */
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type PhotoShape = {
  w: number;
  h: number;
  /** Onde está a peça (0 a 1), quando o fundo é transparente ou branco. */
  box: Box | null;
  /** Contornos da fotografia inteira e só da peça; não dependem da cor. */
  full: number[];
  part: number[] | null;
};

const SIDE = 160;
const CELLS = 16;
/** Abaixo disto, as fotografias mostram a peça de maneiras diferentes. */
export const SAME_VIEW = 0.6;

/** pixels: RGBA da fotografia reduzida a side × side. */
export function readShape(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  side = SIDE,
): PhotoShape {
  const light = new Float32Array(side * side);
  const inside = new Uint8Array(side * side);
  let clear = 0;
  let white = 0;
  let edge = 0;
  for (let i = 0; i < side * side; i++) {
    const a = pixels[i * 4 + 3]! / 255;
    const c = [0, 1, 2].map((k) => pixels[i * 4 + k]! * a + 255 * (1 - a));
    light[i] = 0.3 * c[0]! + 0.59 * c[1]! + 0.11 * c[2]!;
    inside[i] = a > 0.4 && Math.min(...c) < 236 ? 1 : 0;
    if (a <= 0.4) clear++;
    const x = i % side;
    const y = (i - x) / side;
    if (x < 2 || y < 2 || x >= side - 2 || y >= side - 2) {
      edge++;
      if (Math.min(...c) >= 236) white++;
    }
  }
  // Num recorte, a peça é tudo o que não é transparente, mesmo que seja branca.
  const cut = clear > side * side * 0.02;
  if (cut) for (let i = 0; i < side * side; i++) inside[i] = pixels[i * 4 + 3]! > 102 ? 1 : 0;
  const box = cut || white > edge * 0.85 ? bounds(inside, side) : null;
  const all = { x0: 0, y0: 0, x1: 1, y1: 1 };
  return { w, h, box, full: contours(light, side, all), part: box && contours(light, side, box) };
}

function bounds(inside: Uint8Array, side: number): Box | null {
  const cols = new Uint16Array(side);
  const rows = new Uint16Array(side);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++)
      if (inside[y * side + x]) {
        cols[x]!++;
        rows[y]!++;
      }
  // Pontos soltos não contam.
  const ends = (v: Uint16Array) => {
    let end = v.length;
    while (end > 0 && v[end - 1]! <= 1) end--;
    return [v.findIndex((n) => n > 1), end];
  };
  const [x0, x1] = ends(cols) as [number, number];
  const [y0, y1] = ends(rows) as [number, number];
  if (x0 < 0 || y0 < 0 || x1 - x0 < side * 0.15 || y1 - y0 < side * 0.15) return null;
  return { x0: x0 / side, y0: y0 / side, x1: x1 / side, y1: y1 / side };
}

/** Quanto contorno há em cada quadrado da zona, com média 0 e comprimento 1. */
function contours(light: Float32Array, side: number, b: Box) {
  const sum = new Array<number>(CELLS * CELLS).fill(0);
  const [x0, y0, x1, y1] = [b.x0, b.y0, b.x1, b.y1].map((v) => Math.round(v * side)) as [
    number,
    number,
    number,
    number,
  ];
  for (let y = Math.max(1, y0); y < Math.min(side - 1, y1); y++)
    for (let x = Math.max(1, x0); x < Math.min(side - 1, x1); x++) {
      const i = y * side + x;
      const g =
        Math.abs(light[i + 1]! - light[i - 1]!) + Math.abs(light[i + side]! - light[i - side]!);
      const cx = Math.min(CELLS - 1, Math.floor(((x - x0) / (x1 - x0)) * CELLS));
      const cy = Math.min(CELLS - 1, Math.floor(((y - y0) / (y1 - y0)) * CELLS));
      // A raiz evita que um contorno muito forte (peça escura em fundo claro) abafe os outros.
      sum[cy * CELLS + cx]! += Math.sqrt(g);
    }
  const mean = sum.reduce((a, v) => a + v, 0) / sum.length;
  const len = Math.hypot(...sum.map((v) => v - mean)) || 1;
  return sum.map((v) => (v - mean) / len);
}

const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i]!, 0);

/** Parecença entre duas fotografias, sem contar com a cor: 1 = a mesma vista da peça. */
export function likeness(a: PhotoShape, b: PhotoShape) {
  if (a.part && b.part && a.box && b.box) {
    const ratio = (s: PhotoShape) =>
      ((s.box!.x1 - s.box!.x0) * s.w) / ((s.box!.y1 - s.box!.y0) * s.h);
    const stretch = Math.abs(Math.log(ratio(a) / ratio(b)));
    return dot(a.part, b.part) - Math.max(0, stretch - 0.08);
  }
  return dot(a.full, b.full) - Math.abs(Math.log(a.w / a.h / (b.w / b.h)));
}

/** Tamanho da fotografia dentro do palco, antes de alinhar (igual ao CSS de OrbitStage). */
export function fitted(s: PhotoShape, cutout: boolean, stage: { w: number; h: number }, share = 1) {
  const k = cutout
    ? Math.min(Math.min(stage.w * 0.86, 580) / s.w, Math.min(stage.h * 0.86, 580) / s.h)
    : Math.min((stage.w * share) / s.w, (stage.h * share) / s.h, 1);
  return { w: s.w * k, h: s.h * k };
}

/**
 * Deslocação (px) e escala que põem a peça onde está a da fotografia de referência. null quando não
 * mostram a mesma vista ou quando não se sabe onde está a peça: aí a fotografia fica como é.
 */
export function alignTo(
  ref: { shape: PhotoShape; w: number; h: number },
  own: { shape: PhotoShape; w: number; h: number },
) {
  const a = ref.shape.box;
  const b = own.shape.box;
  if (!a || !b || likeness(ref.shape, own.shape) < SAME_VIEW) return null;
  const scale = Math.sqrt(
    ((a.x1 - a.x0) * ref.w * (a.y1 - a.y0) * ref.h) /
      ((b.x1 - b.x0) * own.w * (b.y1 - b.y0) * own.h),
  );
  if (scale < 0.6 || scale > 1.6) return null;
  const mid = (p: number, q: number, size: number) => ((p + q) / 2 - 0.5) * size;
  return {
    x: mid(a.x0, a.x1, ref.w) - scale * mid(b.x0, b.x1, own.w),
    y: mid(a.y0, a.y1, ref.h) - scale * mid(b.y0, b.y1, own.h),
    scale,
  };
}

const known = new Map<string, PhotoShape | null>();
const pending = new Map<string, Promise<PhotoShape | null>>();

export const shapeOf = (src: string) => known.get(src) ?? undefined;

/** Lê a fotografia uma só vez. null se o servidor dela não deixar: nesse caso não se alinha. */
export function measure(src: string): Promise<PhotoShape | null> {
  const before = pending.get(src);
  if (before) return before;
  const task = new Promise<PhotoShape | null>((done) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onerror = () => {
      if (!showOriginal(img, src)) done(null);
    };
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = SIDE;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, SIDE, SIDE);
        const { data } = ctx.getImageData(0, 0, SIDE, SIDE);
        done(readShape(data, img.naturalWidth, img.naturalHeight));
      } catch {
        done(null);
      }
    };
    // A mesma versão que o palco mostra (OrbitStage), e não a original.
    img.src = photoUrl(src, 1200);
  }).then((s) => {
    known.set(src, s);
    return s;
  });
  pending.set(src, task);
  return task;
}

/**
 * Fotografia da cor nova que mostra a mesma vista da que se está a ver (costas com costas, pormenor
 * com pormenor). Sem uma claramente mais parecida, fica a primeira dessa cor. -1 se não houver nenhuma.
 */
export function matchingView(
  photos: { src: string; color?: string | undefined }[],
  current: number,
  color: string,
  shape: (src: string) => PhotoShape | undefined = shapeOf,
) {
  const at = photos[current];
  const first = photos.findIndex((p) => p.color === color);
  const from = at && shape(at.src);
  if (first < 0 || !from) return first;
  const lead = photos.find((p) => p.color === at.color)!;
  const front = lead === at ? undefined : shape(lead.src);
  let best = first;
  let top = -Infinity;
  photos.forEach((p, i) => {
    const s = p.color === color && shape(p.src);
    if (!s) return;
    const like = likeness(from, s);
    // Fora da fotografia principal, conta também o que a distingue dela: é o que separa as costas
    // da frente quando o cenário e a silhueta são quase iguais.
    const score = front ? (like < 0.4 ? -1 : like - likeness(front, s)) : like;
    if (i === first) top = Math.max(top, score + (front ? 0.02 : 0.08));
    else if (score > top) {
      top = score;
      best = i;
    }
  });
  return best;
}
