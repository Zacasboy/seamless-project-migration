/** Portes para Portugal, com IVA incluído. Quem cobra é a tabela shipping_countries: mudar nos dois sítios. */
export const SHIPPING_COST = 2.99;

/**
 * Limite do regime IOSS (150 € em artigos por remessa). Acima disso o IVA é cobrado na alfândega ao
 * cliente, por isso não aceitamos. A função place_order tem o mesmo limite.
 */
export const EU_MAX_GOODS = 150;

/** Prazo máximo de entrega prometido nos termos, na página de produto e na página inicial. */
export const DELIVERY_MAX_DAYS = 30;

export type TaxRegion = "continente" | "madeira" | "acores";

/** Região do IVA pelo código postal: 90 a 94 é Madeira e Porto Santo, 95 a 99 é Açores. */
export function taxRegion(postalCode: string | undefined): TaxRegion {
  const prefix = Number(/^(\d{2})\d{2}-\d{3}$/.exec(postalCode?.trim() ?? "")?.[1] ?? 0);
  if (prefix >= 95) return "acores";
  if (prefix >= 90) return "madeira";
  return "continente";
}
