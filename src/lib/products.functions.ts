import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { publicCutouts } from "@/lib/photos";

export type Product = Database["public"]["Tables"]["products"]["Row"];

export function publicClient() {
  const url = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) {
    throw new Error(
      "Faltam SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY (ou as versões VITE_) em .env.local ou no servidor.",
    );
  }
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/**
 * Colunas que a loja pública pode ler. O custo e o fornecedor ficam de fora:
 * a base de dados não os mostra a visitantes (migration 20261215020000_hide_product_cost).
 */
export const PUBLIC_PRODUCT_COLUMNS =
  "id,slug,title,description,price,category,gender,image_key,image_url,meta_title,meta_description,published,created_at,sku,garment_type,size_options,color_options,image_alt,stock_status,currency,is_demo,gallery,photo_cutouts";

const forStore = (p: Product): Product => ({
  ...p,
  photo_cutouts: publicCutouts(p) as unknown as NonNullable<Product["photo_cutouts"]>,
});

export const listProducts = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await publicClient()
    .from("products")
    .select(PUBLIC_PRODUCT_COLUMNS)
    .eq("published", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data as unknown as Product[]).map(forStore);
});

/** Durante este tempo, as páginas da loja reutilizam os dados já lidos em vez de os pedirem de novo. */
export const STORE_STALE_MS = 60_000;

/** Catálogo publicado: uma só consulta, partilhada pelo menu e por todas as páginas da loja. */
export const productsQuery = queryOptions({
  queryKey: ["products"],
  queryFn: () => listProducts(),
  staleTime: STORE_STALE_MS,
});

export const getProduct = createServerFn({ method: "GET" })
  .validator((d: { slug: string }) => ({ slug: String(d.slug).slice(0, 120) }))
  .handler(async ({ data }) => {
    const { data: row, error } = await publicClient()
      .from("products")
      .select(PUBLIC_PRODUCT_COLUMNS)
      .eq("slug", data.slug)
      .eq("published", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row ? forStore(row as unknown as Product) : null;
  });
