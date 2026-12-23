import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCart } from "@/lib/cart";
import { productImage } from "@/lib/images";
import { matchingView } from "@/lib/photo-shape";
import type { Product } from "@/lib/products.functions";
import { variantsQuery } from "@/lib/variants.functions";
import {
  NO_VARIANTS,
  canBuy,
  initialColor,
  keepSize,
  optionState,
  galleryPhotos,
  photoOfColor,
  purchaseState,
  type Selection,
} from "@/lib/variants";

export type AddStatus = "idle" | "adding" | "added";

const RECHECK_MS = 2500;

/**
 * Escolha de cor e tamanho de um produto e tudo o que depende dela: fotografias, disponibilidade e
 * compra. Usar com key={product.id} para começar de novo quando o produto muda.
 */
export function useProductSelection(
  product: Product,
  initial: Selection & { suggested?: boolean | undefined } = {},
) {
  const cart = useCart();
  const queryClient = useQueryClient();
  const query = variantsQuery(product.slug);
  const { data = NO_VARIANTS, isPending } = useQuery(query);
  const [pickedColor, setPickedColor] = useState(
    initial.color && !initial.suggested && product.color_options?.includes(initial.color)
      ? initial.color
      : undefined,
  );
  const [size, setSize] = useState(initial.size);
  const [error, setError] = useState<{ on: "color" | "size" | "buy"; text: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState<AddStatus>("idle");
  const busy = useRef(false);

  const photos = useMemo(() => galleryPhotos(product, data), [product, data]);
  const color =
    pickedColor ?? initialColor(product, data, initial.suggested ? initial.color : undefined);
  const colorPhoto = photoOfColor(photos, color);
  // Fotografia vista: a que o cliente abriu ou, até lá, a da cor escolhida.
  const [viewed, setViewed] = useState<number | null>(null);
  // Trocar de cor muda a peça no mesmo sítio; passar fotografias percorre o arco.
  const [swap, setSwap] = useState(false);
  const photoIndex = Math.min(
    viewed ?? (colorPhoto ? photos.indexOf(colorPhoto) : 0),
    Math.max(0, photos.length - 1),
  );
  const selection = { color, size };

  function changed() {
    setError(null);
    setStatus("idle");
  }

  function selectColor(next: string) {
    const kept = keepSize(product, data, next, size);
    setNotice(size && !kept ? `O tamanho ${size} não está disponível em ${next}.` : "");
    setPickedColor(next);
    setSize(kept);
    changed();
  }

  /** A fotografia acompanha a cor e mantém a vista (frente, costas, pormenor); sem fotografia dessa cor, fica a que estava. */
  function pickColor(next: string) {
    selectColor(next);
    const same = matchingView(photos, photoIndex, next);
    setViewed(same < 0 ? photoIndex : same);
    setSwap(true);
  }

  /** Passar para a fotografia de outra cor escolhe essa cor, se se puder comprar. */
  function showPhoto(index: number) {
    setViewed(index);
    setSwap(false);
    const next = photos[index]?.color;
    if (next && next !== color && canBuy(optionState(product, data, { color: next })))
      selectColor(next);
  }

  function pickSize(next: string) {
    setSize(next);
    setNotice("");
    changed();
  }

  /** Devolve o atributo em falta (para lhe dar o foco) ou null. */
  async function add(): Promise<"color" | "size" | null> {
    if (busy.current) return null;
    const now = purchaseState(product, data, selection);
    if (now.kind === "choose") {
      const text =
        now.missing === "color"
          ? "Escolha uma cor para continuar."
          : "Escolha um tamanho para continuar.";
      setError({ on: now.missing, text });
      return now.missing;
    }
    if (now.kind === "sold_out") return null;
    busy.current = true;
    setError(null);
    setStatus("adding");
    try {
      // Volta a ler a disponibilidade; se a rede demorar, vale a leitura que já está na página.
      const fresh = await Promise.race([
        queryClient.fetchQuery({ ...query, staleTime: 0 }).catch(() => data),
        new Promise<typeof data>((r) => setTimeout(() => r(data), RECHECK_MS)),
      ]);
      if (purchaseState(product, fresh, selection).kind !== "ready") {
        setStatus("idle");
        setError({ on: "buy", text: "Esta combinação esgotou entretanto. Escolha outra opção." });
        return null;
      }
      cart.add({
        id: product.id,
        slug: product.slug,
        title: product.title,
        price: Number(product.price),
        image: (colorPhoto ?? photos[0])?.src ?? productImage(product),
        size,
        color,
      });
      setStatus("added");
    } finally {
      busy.current = false;
    }
    return null;
  }

  return {
    product,
    data,
    loading: isPending,
    color,
    size,
    photos,
    photoIndex,
    colorPhoto,
    showPhoto,
    swap,
    colorState: (c: string) => optionState(product, data, { color: c }),
    sizeState: (s: string) => optionState(product, data, { color, size: s }),
    purchase: purchaseState(product, data, selection),
    pickColor,
    pickSize,
    add,
    status,
    error,
    notice,
  };
}

export type ProductSelection = ReturnType<typeof useProductSelection>;
