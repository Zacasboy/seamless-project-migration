// Variantes do fornecedor → variantes da loja (cor traduzida, tamanho, disponível, fotografia por cor).
// Usa a mesma correspondência do checkout, para a loja nunca prometer o que a encomenda recusa.
import type { SupplierVariantRef } from "@/integrations/supabase/types";
import { NO_VARIANTS, type ProductVariants, type StoreVariant } from "@/lib/variants";
import { canon, matchColors } from "./variant-match";

const LOW_STOCK = 5;

type Options = { color_options: string[] | null; size_options: string[] | null };

/**
 * Várias versões do fornecedor podem dar a mesma cor e tamanho na loja ("coffee A", "coffee B"):
 * juntam-se numa só, disponível se alguma o estiver. Cores e tamanhos que a loja não tem à venda
 * ficam de fora.
 */
export function toStoreVariants(product: Options, raw: unknown): ProductVariants {
  const refs = (Array.isArray(raw) ? raw : []) as SupplierVariantRef[];
  if (!refs.length) return NO_VARIANTS;
  const sizes = new Map((product.size_options ?? []).map((s) => [canon(s), s]));
  const colors = product.color_options ?? [];
  const groups: [string | null, SupplierVariantRef[]][] = colors.length
    ? [
        ...matchColors(
          colors,
          refs.map((r) => r.color),
        ),
      ].map(([color, names]) => [
        color,
        refs.filter((r) => r.color !== null && names.includes(r.color)),
      ])
    : [[null, refs]];

  const variants: StoreVariant[] = [];
  const colorImages: Record<string, string> = {};
  for (const [color, list] of groups) {
    const bySize = new Map<string | null, StoreVariant>();
    for (const r of list) {
      const size = sizes.size ? sizes.get(canon(r.size)) : null;
      if (size === undefined) continue;
      const low = r.available && r.stock !== null && r.stock < LOW_STOCK;
      const seen = bySize.get(size);
      if (!seen) bySize.set(size, { color, size, available: r.available, low });
      else if (r.available) {
        seen.low = seen.available ? seen.low && low : low;
        seen.available = true;
      }
      if (color && r.image?.startsWith("https://")) colorImages[color] ??= r.image;
    }
    variants.push(...bySize.values());
  }
  return { known: true, variants, colorImages };
}
