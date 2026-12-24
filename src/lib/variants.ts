// Variantes de um produto na loja: que cores e tamanhos existem, quais têm stock e que fotografias
// mostrar em cada cor. Lógica pura (sem pedidos), partilhada pela vista rápida, pela página do
// produto e pelos conjuntos. Os dados vêm de variants.functions.ts.
import { cutoutMap, keptPhotos, productPhotos, storePhotos, type StorePhoto } from "@/lib/photos";

export type StoreVariant = {
  color: string | null; // nome da cor na loja
  size: string | null;
  available: boolean;
  low: boolean; // últimas unidades
};

export type ProductVariants = {
  /** false = sem dados de variantes: a loja só conhece o estado geral do produto. */
  known: boolean;
  variants: StoreVariant[];
  /** Fotografia original do fornecedor para cada cor da loja. */
  colorImages: Record<string, string>;
};

export const NO_VARIANTS: ProductVariants = { known: false, variants: [], colorImages: {} };

export type Selection = { color?: string | undefined; size?: string | undefined };

/** ok = pode comprar; sold_out = existe mas esgotou; missing = esta combinação não existe. */
export type OptionState = "ok" | "low" | "sold_out" | "missing";

type ProductOptions = {
  color_options?: string[] | null;
  size_options?: string[] | null;
  stock_status?: string | null;
};
type ProductPhotos = Parameters<typeof storePhotos>[0];

const same = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

/** Estado de uma combinação. Um atributo por escolher aceita qualquer valor. */
export function optionState(
  p: ProductOptions,
  data: ProductVariants,
  { color, size }: Selection,
): OptionState {
  if (p.stock_status === "out_of_stock") return "sold_out";
  if (!data.known) return p.stock_status === "low_stock" ? "low" : "ok";
  const match = data.variants.filter(
    (v) => (!color || same(v.color, color)) && (!size || same(v.size, size)),
  );
  if (!match.length) return "missing";
  const open = match.filter((v) => v.available);
  if (!open.length) return "sold_out";
  return open.every((v) => v.low) ? "low" : "ok";
}

export const canBuy = (s: OptionState) => s === "ok" || s === "low";

/** Mantém o tamanho escolhido se ainda se puder comprar na nova cor; senão, limpa-o. */
export function keepSize(p: ProductOptions, data: ProductVariants, color: string, size?: string) {
  return size && canBuy(optionState(p, data, { color, size })) ? size : undefined;
}

export type PurchaseState =
  | { kind: "sold_out" }
  | { kind: "choose"; missing: "color" | "size" }
  | { kind: "ready"; low: boolean };

export function purchaseState(
  p: ProductOptions,
  data: ProductVariants,
  sel: Selection,
): PurchaseState {
  if (!canBuy(optionState(p, data, {}))) return { kind: "sold_out" };
  if ((p.color_options?.length ?? 0) > 0 && !sel.color) return { kind: "choose", missing: "color" };
  if (!canBuy(optionState(p, data, { color: sel.color }))) return { kind: "sold_out" };
  if ((p.size_options?.length ?? 0) > 0 && !sel.size) return { kind: "choose", missing: "size" };
  const s = optionState(p, data, sel);
  return canBuy(s) ? { kind: "ready", low: s === "low" } : { kind: "sold_out" };
}

/**
 * Identifica a mesma fotografia em endereços diferentes: a AliExpress serve-a com vários tamanhos
 * ("…/kf/S1.jpg", "…/kf/S1.jpg_640x640.jpg"). Nos outros sites, o endereço sem parâmetros.
 */
export function photoKey(url: string) {
  const clean = url.split(/[?#]/)[0]!;
  return /(^|\.)(alicdn|aliexpress-media)\.com$/i.test(clean.split("/")[2] ?? "")
    ? clean.split("/").pop()!.split(".")[0]!
    : clean;
}

/** color: a cor que a fotografia mostra, quando o fornecedor a indica. */
export type VariantPhoto = StorePhoto & { color?: string };

/**
 * Todas as fotografias do artigo, cada uma com a cor que mostra: a confirmada no painel ou, sem ela, a
 * que o fornecedor indica. Primeiro a principal, depois uma por cada cor (para as cores ficarem lado a
 * lado ao passar) e, no fim, as restantes. As cores sem fotografia na loja vão buscar a original.
 */
export function galleryPhotos(
  p: ProductPhotos & Pick<ProductOptions, "color_options">,
  data: ProductVariants,
): VariantPhoto[] {
  const colors = p.color_options ?? [];
  const originalOf = new Map<string, string>();
  const confirmed = new Map<string, string>();
  for (const [original, e] of Object.entries(cutoutMap(p))) {
    if (e.url) originalOf.set(e.url, original);
    const cor = colors.find((c) => same(c, e.cor));
    if (cor) confirmed.set(original, cor);
  }
  const colorByKey = new Map(Object.entries(data.colorImages).map(([c, u]) => [photoKey(u), c]));
  const photos: VariantPhoto[] = storePhotos(p).map((x) => {
    const original = originalOf.get(x.src) ?? x.src;
    const c = confirmed.get(original) ?? colorByKey.get(photoKey(original));
    return c ? { ...x, color: c } : x;
  });
  // Uma fotografia confirmada para outra cor não serve, mesmo que o fornecedor a indique para esta.
  const confirmedByKey = new Map([...confirmed].map(([u, c]) => [photoKey(u), c]));
  for (const color of colors) {
    if (photos.some((x) => x.color === color)) continue;
    const supplier = data.colorImages[color];
    const src =
      // Uma descartada só volta se a cor ficasse sem nenhuma imagem.
      keptPhotos(p).find((u) => confirmed.get(u) === color) ??
      productPhotos(p).find((u) => confirmed.get(u) === color) ??
      (supplier && (confirmedByKey.get(photoKey(supplier)) ?? color) === color ? supplier : null);
    if (src && !photos.some((x) => x.src === src)) photos.push({ src, cutout: false, color });
  }
  const lead = photos.filter(
    (x, i) => i === 0 || (x.color && photos.findIndex((y) => y.color === x.color) === i),
  );
  return [...lead, ...photos.filter((x) => !lead.includes(x))];
}

/** Fotografia de uma cor; undefined se não houver. */
export const photoOfColor = (photos: VariantPhoto[], color: string | undefined) =>
  color ? photos.find((x) => x.color === color) : undefined;

/**
 * Cor já escolhida ao abrir, se tiver stock: a única que existe, a sugerida (a do conjunto) quando há
 * fotografia dela, ou a da fotografia principal. Sem certeza, é o cliente que escolhe.
 */
export function initialColor(
  p: ProductOptions & ProductPhotos,
  data: ProductVariants,
  suggested?: string | null,
) {
  const colors = p.color_options ?? [];
  const photos = galleryPhotos(p, data);
  const own = photoOfColor(photos, suggested ?? undefined)?.color;
  const c =
    colors.length === 1
      ? colors[0]
      : own && canBuy(optionState(p, data, { color: own }))
        ? own
        : photos[0]?.color;
  return c && colors.includes(c) && canBuy(optionState(p, data, { color: c })) ? c : undefined;
}

/** Separa a descrição em texto e ficha técnica ("Material: Camurça"), sem acrescentar nada. */
export function splitDescription(description: string | null | undefined) {
  const text: string[] = [];
  const specs: [string, string][] = [];
  for (const line of (description ?? "").split("\n")) {
    const l = line.trim();
    if (!l) continue;
    const m = l.match(/^(\p{L}[^:.]{1,38}):\s*(\S.{0,118})$/u);
    if (m) specs.push([m[1]!.trim(), m[2]!.trim()]);
    else text.push(l);
  }
  return { text: text.join("\n"), specs };
}
