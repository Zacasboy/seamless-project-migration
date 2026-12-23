// Quadro do painel: que artigos à venda não têm o stock confirmado, e porquê.
import type { SupplierVariantRef } from "@/integrations/supabase/types";
import { STALE_API_HOURS } from "@/lib/channels";
import { unmatchedOptions } from "./variant-match";

type Product = {
  id: string;
  title: string;
  stock_status: string;
  size_options: string[] | null;
  color_options: string[] | null;
};
type Link = {
  product_id: string;
  external_variants: unknown;
  last_checked_at: string | null;
  last_error: string | null;
  suppliers: unknown;
};

export type StockIssue = {
  productId: string;
  title: string;
  supplier: string | null;
  lastCheckedAt: string | null;
  problem: string;
  /** Voltar a verificar pode resolver (as opções sem correspondência corrigem-se no produto). */
  retry: boolean;
};

export function stockHealth(products: Product[], links: Link[], now = Date.now()) {
  const issues: StockIssue[] = [];
  for (const p of products) {
    const mine = links.filter((l) => l.product_id === p.id);
    const add = (problem: string, retry: boolean, l?: Link) =>
      issues.push({
        productId: p.id,
        title: p.title,
        supplier: (l?.suppliers as { name?: string } | null | undefined)?.name ?? null,
        lastCheckedAt: l?.last_checked_at ?? null,
        problem,
        retry,
      });
    if (mine.length === 0) {
      if (p.stock_status === "unknown")
        add("Sem fornecedor ligado e com o stock por confirmar. Não pode ser encomendado.", false);
      continue;
    }
    for (const l of mine) {
      const hours = l.last_checked_at ? (now - Date.parse(l.last_checked_at)) / 3600_000 : Infinity;
      if (l.last_error) add(l.last_error, true, l);
      else if (hours > STALE_API_HOURS)
        add(`Sem verificação há mais de ${STALE_API_HOURS} horas.`, true, l);
      const { sizes, colors } = unmatchedOptions(
        p,
        (l.external_variants as SupplierVariantRef[]) ?? [],
      );
      const lost = [
        ...(colors.length ? [`cores: ${colors.join(", ")}`] : []),
        ...(sizes.length ? [`tamanhos: ${sizes.join(", ")}`] : []),
      ];
      if (lost.length)
        add(
          `Opções que não existem no fornecedor e não podem ser encomendadas (${lost.join("; ")}). Corrija-as no produto.`,
          false,
          l,
        );
    }
  }
  const affected = new Set(issues.map((i) => i.productId)).size;
  return { total: products.length, confirmed: products.length - affected, issues };
}
