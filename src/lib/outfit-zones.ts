// Zonas clicáveis sobre a fotografia do conjunto gerada por IA.
// Cada peça guarda a sua zona à parte da posição na composição flat-lay (layout.zone), porque a
// fotografia por IA põe as peças noutros sítios: um modelo vestido não tem nada a ver com a composição.

export type Zone = {
  x: number; // % da largura do quadro (canto superior esquerdo)
  y: number; // % da altura
  w: number;
  h: number;
  /** "ia" = detetada automaticamente na fotografia; "mao" = posta ou corrigida à mão. */
  origem?: "ia" | "mao" | undefined;
};

/** Caixa normalizada 0–1000 no formato [ymin, xmin, ymax, xmax] (o que o Gemini devolve). */
export type Box = [number, number, number, number];

export type Detection = {
  /** Zona de cada peça do conjunto, em % da fotografia inteira. */
  zones: Record<string, Zone>;
  /** Peças do conjunto que a IA não encontrou na fotografia. */
  missing: string[];
  /** Peças encontradas mas diferentes do produto (ex.: com capuz que o produto não tem). */
  mismatches: { key: string; diff: string }[];
  /** Peças que aparecem na fotografia sem estarem no conjunto (com o produto da loja que parece ser, se houver). */
  extras: { label: string; productId?: string | undefined; zone?: Zone | undefined }[];
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v * 10) / 10;

/** Zona da peça sobre a fotografia: a nova (zone) ou a antiga ajustada à mão (layout com altura). */
export function zoneOf(layout: { x: number; y: number; w: number; h?: number | undefined; zone?: Zone | undefined | null }): Zone | null {
  if (layout.zone) return layout.zone;
  if (layout.h) return { x: layout.x, y: layout.y, w: layout.w, h: layout.h, origem: "mao" };
  return null;
}

/** Caixa 0–1000 → zona em % (com uma pequena margem à volta da peça). */
export function boxToZone(box: unknown, pad = 1): Zone | null {
  if (!Array.isArray(box) || box.length !== 4) return null;
  const n = box.map(Number);
  if (n.some((v) => !Number.isFinite(v))) return null;
  let [y0, x0, y1, x1] = n.map((v) => clamp(v, 0, 1000) / 10) as [number, number, number, number];
  if (y1 < y0) [y0, y1] = [y1, y0];
  if (x1 < x0) [x0, x1] = [x1, x0];
  // Caixas minúsculas são ruído.
  if (x1 - x0 < 2 || y1 - y0 < 2) return null;
  x0 = clamp(x0 - pad, 0, 100);
  y0 = clamp(y0 - pad, 0, 100);
  x1 = clamp(x1 + pad, 0, 100);
  y1 = clamp(y1 + pad, 0, 100);
  return { x: round(x0), y: round(y0), w: round(x1 - x0), h: round(y1 - y0), origem: "ia" };
}

/**
 * A fotografia é mostrada num quadro 4:5 com object-cover: se a imagem não for 4:5, parte dela é
 * cortada. Converte uma zona em % da imagem para % do quadro.
 */
export function imageToBoard(z: Zone, imageAspect: number, boardAspect = 4 / 5): Zone {
  if (!Number.isFinite(imageAspect) || imageAspect <= 0 || Math.abs(imageAspect - boardAspect) < 0.005) return z;
  if (imageAspect > boardAspect) {
    // Imagem mais larga: corta dos lados.
    const scale = imageAspect / boardAspect; // largura da imagem em larguras do quadro
    const off = (scale - 1) / 2;
    const x = (z.x / 100) * scale - off;
    const w = (z.w / 100) * scale;
    return clip({ ...z, x: x * 100, w: w * 100 });
  }
  const scale = boardAspect / imageAspect; // altura da imagem em alturas do quadro
  const off = (scale - 1) / 2;
  return clip({ ...z, y: ((z.y / 100) * scale - off) * 100, h: (z.h / 100) * scale * 100 });
}

function clip(z: Zone): Zone {
  const x0 = clamp(z.x, 0, 100);
  const y0 = clamp(z.y, 0, 100);
  const x1 = clamp(z.x + z.w, 0, 100);
  const y1 = clamp(z.y + z.h, 0, 100);
  return { ...z, x: round(x0), y: round(y0), w: round(Math.max(0, x1 - x0)), h: round(Math.max(0, y1 - y0)) };
}

/** Primeiro objeto JSON dentro do texto (o modelo às vezes envolve-o em ```json). */
function firstJson(text: string): unknown {
  const s = text.indexOf("{");
  const e = text.lastIndexOf("}");
  if (s < 0 || e <= s) return null;
  try {
    return JSON.parse(text.slice(s, e + 1));
  } catch {
    return null;
  }
}

/**
 * Lê a resposta da deteção. `keys` são as peças do conjunto pela ordem enviada (p1, p2…);
 * `catalog` são os produtos da loja enviados como candidatos (c1, c2…).
 */
export function parseDetection(text: string, keys: string[], catalog: string[] = []): Detection {
  const json = firstJson(text) as { pieces?: unknown; extras?: unknown } | null;
  if (!json || typeof json !== "object") throw new Error("A deteção das peças não devolveu uma resposta válida.");
  const zones: Record<string, Zone> = {};
  const mismatches: Detection["mismatches"] = [];
  for (const raw of Array.isArray(json.pieces) ? json.pieces : []) {
    const r = raw as { id?: unknown; found?: unknown; box?: unknown; same?: unknown; diff?: unknown };
    const i = Number(/^p(\d+)$/i.exec(String(r.id ?? ""))?.[1]) - 1;
    const key = keys[i];
    if (!key || r.found === false || zones[key]) continue;
    const z = boxToZone(r.box);
    if (!z) continue;
    zones[key] = z;
    if (r.same === false) mismatches.push({ key, diff: String(r.diff ?? "").trim().slice(0, 160) || "different from the product" });
  }
  const extras: Detection["extras"] = [];
  for (const raw of Array.isArray(json.extras) ? json.extras : []) {
    const r = raw as { label?: unknown; catalog?: unknown; box?: unknown };
    const label = String(r.label ?? "").trim().slice(0, 80);
    if (!label) continue;
    const ci = Number(/^c(\d+)$/i.exec(String(r.catalog ?? ""))?.[1]) - 1;
    extras.push({ label, productId: catalog[ci], zone: boxToZone(r.box) ?? undefined });
  }
  return { zones, missing: keys.filter((k) => !zones[k]), mismatches, extras: extras.slice(0, 8) };
}
