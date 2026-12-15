import { BufferAttribute, BufferGeometry, Vector3 } from "three";
import { ringAt, type Ring } from "@/lib/garment/body";

/**
 * Malha a partir de anéis elípticos. `axis: "y"` para tronco/membros (anéis ao longo da altura),
 * `"z"` para sapatos (anéis do calcanhar à biqueira; rz é a altura e oz o desvio vertical).
 * Um anel com `gap` deixa a frente aberta (casacos, decote em V).
 * As coordenadas de textura estão em metros: o tecido tem a mesma escala em todas as peças.
 */
export function ringsGeometry(
  rings: Ring[],
  opts: { segments?: number; axis?: "y" | "z"; arc?: [number, number] } = {},
): BufferGeometry {
  const seg = opts.segments ?? 40;
  const axis = opts.axis ?? "y";
  const closed = !opts.arc && rings.every((r) => !r.gap);
  const n = rings.length;
  const pos = new Float32Array(n * (seg + 1) * 3);
  const uv = new Float32Array(n * (seg + 1) * 2);
  for (let i = 0; i < n; i++) {
    const r = rings[i]!;
    const gap = r.gap ?? 0;
    // Fechado: a costura fica atrás (phi = π). Aberto: a abertura fica à frente (phi = 0).
    const [a0, a1] =
      opts.arc ?? (closed ? [Math.PI, 3 * Math.PI] : [gap / 2, 2 * Math.PI - gap / 2]);
    const per = 2 * Math.PI * Math.sqrt((r.rx * r.rx + r.rz * r.rz) / 2);
    for (let j = 0; j <= seg; j++) {
      const t = j / seg;
      const phi = a0 + (a1 - a0) * t;
      const s = Math.sin(phi);
      const c = Math.cos(phi);
      const k = (i * (seg + 1) + j) * 3;
      if (axis === "y") {
        pos[k] = (r.ox ?? 0) + r.rx * s;
        pos[k + 1] = r.y;
        pos[k + 2] = (r.oz ?? 0) + r.rz * c;
      } else {
        pos[k] = (r.ox ?? 0) + r.rx * s;
        pos[k + 1] = (r.oz ?? 0) + r.rz * c;
        pos[k + 2] = r.y;
      }
      const q = (i * (seg + 1) + j) * 2;
      uv[q] = t * per * ((a1 - a0) / (2 * Math.PI));
      uv[q + 1] = r.y;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j;
      const b = a + seg + 1;
      // Orientação: normais para fora tanto em anéis ascendentes como descendentes.
      const up = rings[i + 1]!.y > rings[i]!.y;
      const flip = axis === "z" ? !up : up;
      if (flip) idx.push(a, a + 1, b, b, a + 1, b + 1);
      else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (closed) weldSeamNormals(g, n, seg);
  return g;
}

function weldSeamNormals(g: BufferGeometry, rings: number, seg: number) {
  const nrm = g.getAttribute("normal") as BufferAttribute;
  for (let i = 0; i < rings; i++) {
    const a = i * (seg + 1);
    const b = a + seg;
    const x = nrm.getX(a) + nrm.getX(b);
    const y = nrm.getY(a) + nrm.getY(b);
    const z = nrm.getZ(a) + nrm.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    nrm.setXYZ(a, x / l, y / l, z / l);
    nrm.setXYZ(b, x / l, y / l, z / l);
  }
  nrm.needsUpdate = true;
}

/** Ponto na superfície de um molde (anéis em y) num ângulo phi (0 = frente), afastado `lift`. */
export function surfacePoint(rings: Ring[], y: number, phi = 0, lift = 0.002): Vector3 {
  const r = ringAt(rings, y);
  const s = Math.sin(phi);
  const c = Math.cos(phi);
  const nx = s / Math.max(r.rx, 1e-4);
  const nz = c / Math.max(r.rz, 1e-4);
  const l = Math.hypot(nx, nz) || 1;
  return new Vector3(
    (r.ox ?? 0) + r.rx * s + (nx / l) * lift,
    y,
    (r.oz ?? 0) + r.rz * c + (nz / l) * lift,
  );
}

/** Tira estreita que segue a superfície entre duas cotas (carcelas, fechos, vincos, costuras). */
export function surfaceStrip(
  rings: Ring[],
  y0: number,
  y1: number,
  opts: { phi?: number; width: number | ((y: number) => number); lift?: number; steps?: number },
): BufferGeometry {
  const steps = opts.steps ?? 16;
  const phi = opts.phi ?? 0;
  const lift = opts.lift ?? 0.003;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = y0 + ((y1 - y0) * i) / steps;
    const r = ringAt(rings, y);
    const per = Math.sqrt((r.rx * r.rx + r.rz * r.rz) / 2) || 0.1;
    const w = typeof opts.width === "function" ? opts.width(y) : opts.width;
    const dphi = w / 2 / per;
    for (const d of [-dphi, dphi]) {
      const p = surfacePoint(rings, y, phi + d, lift);
      pos.push(p.x, p.y, p.z);
      uv.push(d > 0 ? w : 0, y);
    }
    if (i < steps) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Faixa que acompanha a borda de uma abertura (lapelas, frente do cardigan): para cada cota entre
 * y0 e y1, une a borda da abertura a um ponto `spread` radianos para o lado, ligeiramente levantado.
 */
export function edgeBand(
  rings: Ring[],
  y0: number,
  y1: number,
  side: 1 | -1,
  spread: (y: number) => number,
  lift = 0.006,
): BufferGeometry {
  const steps = 14;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = y0 + ((y1 - y0) * i) / steps;
    const r = ringAt(rings, y);
    const gap = interpGap(rings, y);
    const edge = side * (gap / 2);
    const a = surfacePoint(rings, y, edge, lift);
    const b = surfacePoint(rings, y, edge + side * spread(y), lift * 0.5);
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    uv.push(0, y, spread(y) * r.rx, y);
    if (i < steps) {
      const k = i * 2;
      if (side > 0) idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      else idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function interpGap(rings: Ring[], y: number): number {
  const sorted = [...rings].sort((p, q) => p.y - q.y);
  if (y <= sorted[0]!.y) return sorted[0]!.gap ?? 0;
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]!;
    const b = sorted[i]!;
    if (y <= b.y) {
      const k = (y - a.y) / (b.y - a.y || 1);
      return (a.gap ?? 0) + ((b.gap ?? 0) - (a.gap ?? 0)) * k;
    }
  }
  return sorted[sorted.length - 1]!.gap ?? 0;
}

/** Anel ligeiramente maior de um molde numa cota: bainhas, punhos, cós, golas. */
export function band(rings: Ring[], y: number, height: number, grow: number, gap?: number): Ring[] {
  const r = ringAt(rings, y);
  const top = ringAt(
    rings,
    Math.min(
      y + height,
      rings.reduce((m, q) => Math.max(m, q.y), -9),
    ),
  );
  const g = gap ?? 0;
  return [
    { y, rx: r.rx + grow, rz: r.rz + grow, oz: r.oz ?? 0, gap: g },
    { y: y + height, rx: top.rx + grow, rz: top.rz + grow, oz: top.oz ?? 0, gap: g },
  ];
}

/**
 * Linha sobre a superfície por pontos (cota, ângulo): bolsos inclinados, pespontos, palas.
 * A espessura é medida na superfície, perpendicular à linha.
 */
export function surfaceLine(
  rings: Ring[],
  pts: [number, number][],
  width = 0.004,
  lift = 0.003,
): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const uv: number[] = [];
  const steps = 6;
  const dense: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [y0, p0] = pts[i]!;
    const [y1, p1] = pts[i + 1]!;
    for (let s = 0; s < steps; s++)
      dense.push([y0 + ((y1 - y0) * s) / steps, p0 + ((p1 - p0) * s) / steps]);
  }
  dense.push(pts[pts.length - 1]!);
  for (let i = 0; i < dense.length; i++) {
    const [y, phi] = dense[i]!;
    const [yn, pn] = dense[Math.min(i + 1, dense.length - 1)]!;
    const [yp, pp] = dense[Math.max(i - 1, 0)]!;
    const r = ringAt(rings, y);
    const per = Math.sqrt((r.rx * r.rx + r.rz * r.rz) / 2) || 0.1;
    // Direção da linha no plano (arco, altura) e a sua perpendicular.
    const tx = (pn - pp) * per;
    const ty = yn - yp;
    const l = Math.hypot(tx, ty) || 1;
    const nx = -ty / l;
    const ny = tx / l;
    for (const s of [-1, 1]) {
      const p = surfacePoint(
        rings,
        y + (ny * width * s) / 2,
        phi + (nx * width * s) / 2 / per,
        lift,
      );
      pos.push(p.x, p.y, p.z);
      uv.push(s > 0 ? width : 0, y);
    }
    if (i < dense.length - 1) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Remendo na superfície entre duas cotas e dois ângulos (bolsos, palas, bolso canguru). */
export function surfacePatch(
  rings: Ring[],
  y0: number,
  y1: number,
  phi0: number,
  phi1: number,
  lift = 0.004,
): BufferGeometry {
  const rs: Ring[] = [y0, (y0 + y1) / 2, y1].map((y) => {
    const r = ringAt(rings, y);
    return { ...r, rx: r.rx + lift, rz: r.rz + lift };
  });
  return ringsGeometry(rs, { segments: 10, arc: [phi0, phi1] });
}
