import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { STORE_STALE_MS } from "@/lib/products.functions";
import { NO_VARIANTS, type ProductVariants } from "@/lib/variants";

/**
 * Variantes de um produto publicado, para a loja. As ligações aos fornecedores são privadas: o
 * servidor lê-as e só devolve cor, tamanho, se há stock e a fotografia de cada cor. Nunca custos,
 * quantidades, referências nem o fornecedor.
 */
export const getProductVariants = createServerFn({ method: "GET" })
  .validator((d: { slug: string }) => ({ slug: String(d.slug).slice(0, 120) }))
  .handler(async ({ data }): Promise<ProductVariants> => {
    if (!process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim()) return NO_VARIANTS;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: product, error } = await supabaseAdmin
      .from("products")
      .select("id, color_options, size_options")
      .eq("slug", data.slug)
      .eq("published", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!product) return NO_VARIANTS;
    const { data: link, error: linkError } = await supabaseAdmin
      .from("product_supplier_links")
      .select("external_variants")
      .eq("product_id", product.id)
      .maybeSingle();
    if (linkError) throw new Error(linkError.message);
    const { toStoreVariants } = await import("@/server/store-variants");
    return toStoreVariants(product, link?.external_variants);
  });

/** Sem dados de variantes (ou com erro), a loja continua a funcionar com o estado geral do produto. */
export const variantsQuery = (slug: string) =>
  queryOptions({
    queryKey: ["product-variants", slug],
    queryFn: () => getProductVariants({ data: { slug } }).catch((): ProductVariants => NO_VARIANTS),
    staleTime: STORE_STALE_MS,
  });
