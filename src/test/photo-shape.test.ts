import {
  SAME_VIEW,
  alignTo,
  fitted,
  likeness,
  matchingView,
  readShape,
  type PhotoShape,
} from "@/lib/photo-shape";

const SIDE = 160;
type Draw = (x: number, y: number) => [number, number, number, number];
const shape = (draw: Draw, w = 800, h = 800) => {
  const px = new Uint8ClampedArray(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) px.set(draw(x / SIDE, y / SIDE), (y * SIDE + x) * 4);
  return readShape(px, w, h, SIDE);
};
/** Peça em T (mangas e corpo) numa cor, sobre branco ou transparente. */
const tee =
  (rgb: [number, number, number], x0 = 0.2, size = 0.6, back: 0 | 255 = 255): Draw =>
  (x, y) => {
    const u = (x - x0) / size;
    const v = (y - 0.2) / size;
    const on = u >= 0 && u < 1 && v >= 0 && v < 1 && (v < 0.3 || (u > 0.25 && u < 0.75));
    return on ? [...rgb, 255] : [255, 255, 255, back];
  };
const shoe: Draw = (x, y) =>
  x > 0.1 && x < 0.9 && y > 0.4 + 0.2 * Math.abs(x - 0.3) && y < 0.75
    ? [20, 20, 20, 255]
    : [255, 255, 255, 255];

describe("mesma peça noutra cor", () => {
  it("encontra a peça sobre fundo branco e em recortes, mesmo de peças brancas", () => {
    for (const s of [shape(tee([10, 10, 10])), shape(tee([255, 255, 255], 0.2, 0.6, 0))]) {
      expect(s.box!.x0).toBeCloseTo(0.2, 1);
      expect(s.box!.x1).toBeCloseTo(0.8, 1);
    }
  });

  it("não tenta alinhar fotografias com cenário", () => {
    const scene = shape((x, y) => [200 - x * 90, 120, 60 + y * 90, 255]);
    expect(scene.box).toBeNull();
    const s = { shape: scene, w: 500, h: 500 };
    expect(alignTo(s, s)).toBeNull();
  });

  it("a mesma vista é parecida em qualquer cor; outra peça ou ângulo não", () => {
    const black = shape(tee([10, 10, 10]));
    expect(likeness(black, shape(tee([200, 60, 60])))).toBeGreaterThan(0.9);
    expect(likeness(black, shape(shoe))).toBeLessThan(SAME_VIEW);
    const at = (s: PhotoShape) => ({ shape: s, w: 500, h: 500 });
    expect(alignTo(at(black), at(shape(shoe)))).toBeNull();
  });

  it("alinha o centro e o tamanho sem deformar", () => {
    const ref = shape(tee([10, 10, 10], 0.2, 0.6));
    const own = shape(tee([200, 60, 60], 0.1, 0.5));
    const t = alignTo({ shape: ref, w: 500, h: 500 }, { shape: own, w: 500, h: 500 })!;
    expect(t.scale).toBeCloseTo(1.2, 1);
    // Centro da peça: 0,35 da largura na original e 0,5 na de referência.
    const centre = t.x + t.scale * (0.35 - 0.5) * 500;
    expect(Math.abs(centre)).toBeLessThan(5);
  });

  it("os recortes não passam de 580 px, para não perderem nitidez", () => {
    const s = shape(shoe, 750, 750);
    expect(fitted(s, true, { w: 2000, h: 2000 }).h).toBe(580);
    expect(fitted(s, false, { w: 2000, h: 2000 }).h).toBe(750);
  });

  it("ao trocar de cor, mantém a vista que se estava a ver", () => {
    const front = tee([10, 10, 10]);
    const shapes: Record<string, PhotoShape> = {
      a1: shape(front),
      a2: shape(shoe),
      b1: shape(tee([200, 60, 60])),
      b2: shape(shoe),
    };
    const photos = [
      { src: "a1", color: "Preto" },
      { src: "a2", color: "Preto" },
      { src: "b1", color: "Bege" },
      { src: "b2", color: "Bege" },
    ];
    const of = (src: string) => shapes[src];
    expect(matchingView(photos, 0, "Bege", of)).toBe(2);
    expect(matchingView(photos, 1, "Bege", of)).toBe(3);
    // Sem medidas, a primeira dessa cor; sem fotografia, -1.
    expect(matchingView(photos, 1, "Bege", () => undefined)).toBe(2);
    expect(matchingView(photos, 1, "Verde", of)).toBe(-1);
  });
});
