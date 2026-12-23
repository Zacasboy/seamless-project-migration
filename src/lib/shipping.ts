/** Portes fixos por encomenda, com IVA incluído. Quem cobra é a função place_order: mudar nos dois sítios. */
export const SHIPPING_COST = 2.99;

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
