import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { COUNTRY_CODES } from "@/lib/countries";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin } from "@/lib/admin-guard";
import { stripHtml } from "@/lib/import-products";
import type { Database, SupplierVariantRef } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";

// Funções do painel para fornecedores com API. Os módulos de servidor são carregados
// dentro dos handlers para nunca entrarem no código do browser.

const PROVIDERS = ["cj", "bigbuy", "printful", "brandsgateway", "aliexpress"] as const;
import { CATEGORY_NAMES as CATEGORIES } from "@/lib/taxonomy";

async function assertAdmin(ctx: Parameters<typeof requireAdmin>[0]) {
  await requireAdmin(ctx);
}

// Limite de tempo para não deixar o painel à espera sem fim.
function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, rej) =>
      setTimeout(
        () => rej(new Error(`${what} demorou mais de ${Math.round(ms / 1000)} s. Tente de novo.`)),
        ms,
      ),
    ),
  ]);
}

// Ficha do fornecedor em linhas "Nome: valor", sem dados irrelevantes para o cliente.
const SPEC_SKIP = /^(brand name|brand|model number|model|origin|place of origin|cn|certification|high-concerned chemical|choice|semi_choice|item id|sku|is_customized|release date|department name)$/i;
function specText(specs: { name: string; value: string }[] | undefined, existing: string) {
  const have = existing.toLowerCase();
  return (specs ?? [])
    .filter((s) => !SPEC_SKIP.test(s.name) && !have.includes(`${s.name.toLowerCase()}:`))
    .map((s) => `${s.name}: ${s.value}`)
    .join("\n");
}

const friendly = (e: unknown) =>
  e instanceof Error ? e.message : "Não foi possível falar com o fornecedor.";

type Adapter = import("@/server/suppliers").SupplierAdapter;
type Shipping = import("@/server/suppliers").SupplierShipping;

/**
 * Portes do fornecedor para Portugal (1 unidade). Nunca faz falhar a importação: sem consulta
 * disponível ou com erro, devolve shipping null e a razão.
 */
async function lookupShipping(
  adapter: Adapter,
  externalId: string,
  variantId: string | null,
): Promise<{ shipping: Shipping | null; shippingNote: string | null }> {
  if (!adapter.fetchShipping)
    return { shipping: null, shippingNote: `${adapter.name} não indica portes por API.` };
  try {
    const shipping = await withTimeout(adapter.fetchShipping(externalId, variantId), 25_000, "A consulta de portes");
    return {
      shipping,
      shippingNote: shipping ? null : "O fornecedor não indicou envio para Portugal.",
    };
  } catch (e) {
    return { shipping: null, shippingNote: `Portes por consultar: ${friendly(e)}` };
  }
}

const shippingColumns = (s: Shipping | null) => ({
  shipping_cost: s ? Math.round(s.cost * 100) / 100 : null,
  shipping_currency: s?.currency ?? null,
  shipping_method: s?.method?.slice(0, 120) ?? null,
  shipping_days_min: s?.daysMin ?? null,
  shipping_days_max: s?.daysMax ?? null,
  shipping_checked_at: new Date().toISOString(),
});

const missingShippingColumns = (msg: string | undefined) => /shipping_/i.test(msg ?? "");

export const getSupplierStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { ADAPTERS } = await import("@/server/suppliers");
    const { data: rows } = await context.supabase
      .from("suppliers")
      .select("provider_key, last_synced_at, last_sync_error")
      .not("provider_key", "is", null);
    const { credentialStatus } = await import("@/server/supplier-credentials");
    const ae = ADAPTERS.aliexpress.configured() ? await credentialStatus("aliexpress") : null;
    return Object.values(ADAPTERS).map((a) => {
      const r = rows?.find((x) => x.provider_key === a.key);
      return {
        // Só a AliExpress usa autorização da conta (OAuth); sem segredos, só datas.
        oauth:
          a.key === "aliexpress"
            ? { authorized: !!ae, expiresAt: ae?.expires_at ?? null, account: ae?.account ?? null }
            : null,
        key: a.key,
        name: a.name,
        env: a.env,
        configured: a.configured(),
        linked: !!r,
        lastSyncedAt: r?.last_synced_at ?? null,
        lastError: r?.last_sync_error ?? null,
      };
    });
  });

/** Testa mesmo a ligação (pedido leve ao fornecedor); não guarda nada. */
export const testSupplierConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ provider: z.enum(PROVIDERS) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { ADAPTERS } = await import("@/server/suppliers");
    const a = ADAPTERS[data.provider];
    if (!a.configured()) return { ok: false, message: `Faltam as variáveis ${a.env.join(", ")}` };
    try {
      const detail = await a.ping();
      return { ok: true, message: `Ligação confirmada${detail ? ` · ${detail}` : ""}` };
    } catch (e) {
      return { ok: false, message: friendly(e) };
    }
  });

const refSchema = z.object({
  input: z.string().trim().min(3).max(500),
  provider: z.enum(PROVIDERS).optional(),
});

export const previewSupplierProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => refSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { resolveRef } = await import("@/server/suppliers");
    const ref = resolveRef(data.input, data.provider);
    if (!ref)
      throw new Error(
        "Não reconheci o link. Cole o link do produto na CJ, AliExpress, BigBuy ou Printful, ou escolha o fornecedor e cole a referência.",
      );
    if (!ref.adapter.configured())
      throw new Error(
        `${ref.adapter.name} ainda não está ligado: faltam ${ref.adapter.env.join(", ")} no servidor.`,
      );
    let p;
    try {
      p = await withTimeout(ref.adapter.fetchProduct(ref.id), 40_000, "O fornecedor");
    } catch (e) {
      throw new Error(friendly(e));
    }
    const first = p.variants.find((v) => v.available) ?? p.variants[0];
    return { ...p, ...(await lookupShipping(ref.adapter, p.externalId, first?.id ?? null)) };
  });

// Mensagem legível em vez do JSON de validação.
function parseOrExplain<S extends z.ZodTypeAny>(schema: S, d: unknown): z.output<S> {
  const r = schema.safeParse(d);
  if (r.success) return r.data;
  const i = r.error.issues[0]!;
  const field = { variantIds: "Variantes", images: "Fotografias", title: "Nome", price: "Preço" }[String(i.path[0])] ?? String(i.path[0] ?? "Dados");
  throw new Error(`${field}: ${i.message}`);
}

const importSchema = refSchema.extend({
  title: z.string().trim().min(2).max(160),
  category: z.enum(CATEGORIES),
  gender: z.enum(["mulher", "homem", "unisex"]),
  price: z.number().positive().max(100000),
  fxRate: z.number().positive().max(100).default(1), // moeda do fornecedor → EUR
  publish: z.boolean(),
  variantIds: z.array(z.string().max(120)).max(1000, "no máximo 1000 variantes").optional(),
  // Fotografias escolhidas, pela ordem (a primeira é a principal). Só aceita as do fornecedor.
  images: z.array(z.string().url().max(1000)).min(1, "escolha pelo menos uma").max(20, "no máximo 20").optional(),
});

const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "artigo";

export const importSupplierProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => parseOrExplain(importSchema, d))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    await assertAdmin(context);
    const { resolveRef } = await import("@/server/suppliers");
    const { productStockStatus } = await import("@/server/supplier-sync");
    const ref = resolveRef(data.input, data.provider);
    if (!ref || !ref.adapter.configured()) throw new Error("Fornecedor por ligar.");

    // Dados do produto lidos de novo no servidor: custo, imagens e stock nunca vêm do browser.
    let p;
    try {
      p = await withTimeout(ref.adapter.fetchProduct(ref.id), 40_000, "O fornecedor");
    } catch (e) {
      throw new Error(friendly(e));
    }
    if (p.images.length === 0)
      throw new Error("O fornecedor não tem fotografias https para este produto.");
    const images = data.images?.length ? data.images.filter((u) => p.images.includes(u)) : p.images.slice(0, 20);
    if (images.length === 0) throw new Error("As fotografias escolhidas já não existem no fornecedor. Pré-visualize de novo.");

    const { data: supplier } = await db
      .from("suppliers")
      .select("id")
      .eq("provider_key", ref.adapter.key)
      .maybeSingle();
    if (!supplier)
      throw new Error(
        "Falta aplicar a atualização da base de dados 20261116050000_supplier_links.sql.",
      );

    const { data: existing } = await db
      .from("product_supplier_links")
      .select("product_id")
      .eq("supplier_id", supplier.id)
      .eq("external_product_id", p.externalId)
      .maybeSingle();
    if (existing) throw new Error("Este produto do fornecedor já foi importado.");

    const variants = (
      data.variantIds?.length
        ? p.variants.filter((v) => data.variantIds!.includes(v.id))
        : p.variants
    ).map((v) => ({
      id: v.id,
      sku: v.sku,
      size: v.size,
      color: v.color,
      stock: v.stock,
      available: v.available,
      ...(v.image ? { image: v.image } : {}),
    }));
    if (variants.length === 0) throw new Error("Escolha pelo menos uma variante.");
    const costs = p.variants.map((v) => v.cost).filter((c): c is number => c !== null);
    const cost = costs.length ? Math.round(Math.max(...costs) * data.fxRate * 100) / 100 : null;

    const freeSlug = async (title: string) => {
      const base = slugify(title);
      const { data: clash } = await db.from("products").select("slug").like("slug", `${base}%`);
      const taken = new Set((clash ?? []).map((r) => r.slug));
      let slug = base;
      for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
      return slug;
    };
    const slug = await freeSlug(data.title);

    const uniq = (xs: (string | null)[]) =>
      [...new Set(xs.filter((x): x is string => !!x))].slice(0, 20);
    const row = {
        slug,
        title: data.title,
        description: (() => {
          const d = stripHtml(p.description, " ").replace(/\s+/g, " ").trim().slice(0, 2000);
          const specs = specText(p.specs, d);
          return [d, specs].filter(Boolean).join("\n\n").slice(0, 4000);
        })(),
        price: Math.round(data.price * 100) / 100,
        cost,
        currency: "EUR",
        category: data.category,
        gender: data.gender,
        image_url: images[0]!,
        image_alt: data.title,
        size_options: uniq(variants.map((v) => v.size)),
        color_options: uniq(variants.map((v) => v.color)),
        stock_status: productStockStatus(variants),
        supplier: ref.adapter.name,
        sku: null,
        published: data.publish,
        is_demo: false,
    };
    // Galeria (coluna products.gallery); se a base de dados ainda não a tiver, grava só a principal.
    let { data: product, error } = await db
      .from("products")
      .insert({ ...row, gallery: images } as typeof row)
      .select("id, slug")
      .single();
    if (error && /gallery/i.test(error.message))
      ({ data: product, error } = await db.from("products").insert(row).select("id, slug").single());
    if (error || !product) throw new Error(`Não foi possível gravar o produto: ${error?.message}`);

    const { shipping } = await lookupShipping(ref.adapter, p.externalId, variants.find((v) => v.available)?.id ?? variants[0]!.id);
    const link = {
      product_id: product.id,
      supplier_id: supplier.id,
      external_product_id: p.externalId,
      external_variants: variants,
      supplier_product_url: p.url,
      supplier_sku: variants[0]?.sku ?? null,
      supplier_cost: costs.length ? Math.max(...costs) : null,
      supplier_currency: p.currency,
      availability_status: productStockStatus(variants),
      last_checked_at: new Date().toISOString(),
    };
    let { error: linkError } = await db
      .from("product_supplier_links")
      .insert({ ...link, ...shippingColumns(shipping) });
    // Base de dados sem as colunas de portes (migration por aplicar): liga na mesma, sem portes.
    if (linkError && missingShippingColumns(linkError.message))
      ({ error: linkError } = await db.from("product_supplier_links").insert(link));
    if (linkError) {
      await db.from("products").delete().eq("id", product.id);
      throw new Error(`Não foi possível ligar o produto ao fornecedor: ${linkError.message}`);
    }
    // Rotinas automáticas no produto acabado de importar (sem IA; falhas não bloqueiam a importação).
    if (process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim()) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { runRules } = await import("@/server/agents/rules");
        await runRules(supabaseAdmin as unknown as import("@/server/agents/journal").Db, {
          trigger: "import",
          userId: context.userId,
          productIds: [product.id],
          hints: { [product.id]: [p.title, specText(p.specs, "")] },
        });
        // O endereço segue o nome já arrumado pelas rotinas, e não o do fornecedor.
        const { data: now } = await db.from("products").select("title").eq("id", product.id).single();
        if (now && slugify(now.title) !== slugify(data.title)) {
          const clean = await freeSlug(now.title);
          const { error: slugError } = await db.from("products").update({ slug: clean }).eq("id", product.id);
          if (!slugError) product.slug = clean;
        }
      } catch (e) {
        console.error("[regras após importação]", (e as Error).message);
      }
    }
    return { slug: product.slug };
  });

export const syncSuppliersNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({ productIds: z.array(z.string().uuid()).max(100).optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { syncSupplierStock } = await import("@/server/supplier-sync");
    return syncSupplierStock(context.supabase, data.productIds);
  });

/** Artigos à venda cujo stock não está confirmado, e porquê. */
export const getStockHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const [products, links] = await Promise.all([
      context.supabase
        .from("products")
        .select("id, title, stock_status, size_options, color_options")
        .eq("published", true)
        .order("title")
        .limit(1000),
      context.supabase
        .from("product_supplier_links")
        .select("product_id, external_variants, last_checked_at, last_error, suppliers(name)")
        .not("external_product_id", "is", null)
        .limit(1000),
    ]);
    const error = products.error ?? links.error;
    if (error) throw new Error(error.message);
    const { stockHealth } = await import("@/server/stock-health");
    return stockHealth(products.data ?? [], links.data ?? []);
  });

export const checkOrderSupplierStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    await assertAdmin(context);
    const { data: items, error } = await db
      .from("order_items")
      .select("id, product_id, size, color, quantity, title")
      .eq("order_id", data.orderId);
    if (error) throw new Error(error.message);
    const { verifyLines } = await import("@/server/supplier-sync");
    const lines = (items ?? []).flatMap((i) =>
      i.product_id ? [{ ...i, product_id: i.product_id }] : [],
    );
    const checks = lines.length ? await verifyLines(db, lines) : [];
    const byItem = new Map(lines.map((l, n) => [l.id, checks[n]!]));
    return {
      checkedAt: new Date().toISOString(),
      // Artigo apagado da loja: já não há nada que o confirme.
      items: (items ?? []).map((i) => ({
        id: i.id,
        state: byItem.get(i.id)?.state ?? ("missing" as const),
        available: byItem.get(i.id)?.available ?? null,
      })),
    };
  });

// Início da ligação à conta AliExpress: devolve o link de autorização e guarda um
// "state" aleatório num cookie httpOnly, confirmado no regresso (proteção CSRF).
export const startAliExpressAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { aliexpressAdapter, authorizeUrl, aliexpressRedirectUri } = await import(
      "@/server/suppliers/aliexpress"
    );
    if (!aliexpressAdapter.configured())
      throw new Error(
        `Faltam no servidor: ${aliexpressAdapter.env.join(", ")}. Defina-as na Vercel e faça redeploy.`,
      );
    const { randomBytes } = await import("node:crypto");
    const { setCookie, getRequestUrl } = await import("@tanstack/react-start/server");
    const state = randomBytes(24).toString("base64url");
    const redirectUri = aliexpressRedirectUri(getRequestUrl().origin);
    setCookie("ae_oauth_state", state, {
      httpOnly: true,
      secure: redirectUri.startsWith("https://"),
      sameSite: "lax",
      path: "/api/aliexpress",
      maxAge: 600,
    });
    return { url: authorizeUrl(redirectUri, state) };
  });

// Verificação automática dos canais selecionados; grava o estado de cada fornecedor.
export const checkChannels = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { runChannelCheck } = await import("@/server/channel-check");
    return {
      checkedAt: new Date().toISOString(),
      channels: await runChannelCheck(context.supabase, { write: true }),
    };
  });

// Link de importação de um produto (para o painel: ver no fornecedor, recarregar fotografias e ficha).
export const getProductSupplier = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ productId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: link } = await context.supabase
      .from("product_supplier_links")
      .select("*, suppliers(name, provider_key)")
      .eq("product_id", data.productId)
      .maybeSingle();
    if (!link) return null;
    const sup = link.suppliers as unknown as { name: string; provider_key: string | null } | null;
    return {
      supplier: sup?.name ?? null,
      provider: sup?.provider_key ?? null,
      externalId: link.external_product_id,
      url: link.supplier_product_url,
      lastCheckedAt: link.last_checked_at,
      supplierCost: link.supplier_cost,
      supplierCurrency: link.supplier_currency,
      shipping:
        link.shipping_checked_at === undefined
          ? undefined // coluna ainda não existe
          : {
              cost: link.shipping_cost,
              currency: link.shipping_currency,
              method: link.shipping_method,
              daysMin: link.shipping_days_min,
              daysMax: link.shipping_days_max,
              checkedAt: link.shipping_checked_at,
            },
    };
  });

// Vai buscar de novo ao fornecedor: fotografias (para escolher) e ficha técnica (acrescentada à descrição);
// depois corre as rotinas neste produto com o nome original do fornecedor como pista.
export const refreshFromSupplier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ productId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    await assertAdmin(context);
    const { data: link } = await db
      .from("product_supplier_links")
      .select("external_product_id, external_variants, suppliers(provider_key)")
      .eq("product_id", data.productId)
      .maybeSingle();
    const key = (link?.suppliers as unknown as { provider_key: string | null } | null)?.provider_key;
    if (!link?.external_product_id || !key) throw new Error("Este produto não foi importado por link: não há fornecedor para consultar.");
    const { ADAPTERS } = await import("@/server/suppliers");
    const adapter = ADAPTERS[key as keyof typeof ADAPTERS];
    if (!adapter?.configured()) throw new Error("O fornecedor deste produto não está ligado.");
    let p;
    try {
      p = await withTimeout(adapter.fetchProduct(link.external_product_id), 40_000, "O fornecedor");
    } catch (e) {
      throw new Error(friendly(e));
    }
    // Fotografia de cada cor (a CJ só a dá aqui, não na sincronização diária de stock).
    const saved = Array.isArray(link.external_variants) ? link.external_variants : [];
    const images = new Map(p.variants.map((v) => [v.id, v.image]));
    const withImages = (saved as unknown as SupplierVariantRef[]).map((v) => {
      const image = images.get(v.id);
      return image ? { ...v, image } : v;
    });
    if (JSON.stringify(withImages) !== JSON.stringify(saved))
      await db
        .from("product_supplier_links")
        .update({ external_variants: withImages })
        .eq("product_id", data.productId);
    const first = p.variants.find((v) => v.available) ?? p.variants[0];
    const ship = await lookupShipping(adapter, link.external_product_id, first?.id ?? null);
    if (ship.shipping || !ship.shippingNote?.startsWith("Portes por consultar"))
      await db
        .from("product_supplier_links")
        .update(shippingColumns(ship.shipping))
        .eq("product_id", data.productId);
    const { data: prod } = await db.from("products").select("description").eq("id", data.productId).single();
    const current = (prod?.description ?? "").trim();
    const specs = specText(p.specs, current);
    if (specs) {
      const { error } = await db
        .from("products")
        .update({ description: [current, specs].filter(Boolean).join("\n\n").slice(0, 4000) })
        .eq("id", data.productId);
      if (error) throw new Error(error.message);
    }
    let summary = specs ? "Ficha do fornecedor acrescentada à descrição." : "A ficha do fornecedor já estava na descrição.";
    summary += ship.shipping
      ? ` Portes: ${ship.shipping.cost.toFixed(2)} ${ship.shipping.currency}.`
      : ` ${ship.shippingNote}`;
    if (process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim()) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { runRules } = await import("@/server/agents/rules");
      const r = await runRules(supabaseAdmin as unknown as import("@/server/agents/journal").Db, {
        trigger: "manual",
        userId: context.userId,
        productIds: [data.productId],
        hints: { [data.productId]: [p.title, specText(p.specs, "")] },
      });
      if (!("skipped" in r)) summary += ` Rotinas: ${r.summary}`;
    }
    return { images: p.images.slice(0, 30), title: p.title, summary };
  });

// Botão «Sincronizar Meta Ads» em Canais e anúncios.
export const syncMetaAdsNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { syncMetaAds } = await import("@/server/meta-ads");
    return syncMetaAds(context.supabase);
  });

// Atualiza os portes (envio para Portugal) de todos os produtos importados por API, ou de um só.
// Serve para preencher os produtos importados antes de a importação guardar portes.
export const refreshSupplierShipping = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({ productId: z.string().uuid().optional(), onlyMissing: z.boolean().default(false) }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    await assertAdmin(context);
    let q = db
      .from("product_supplier_links")
      .select("*, suppliers(provider_key)")
      .not("external_product_id", "is", null);
    if (data.productId) q = q.eq("product_id", data.productId);
    const { data: links, error } = await q;
    if (error) throw new Error(error.message);
    if ((links ?? []).length && links![0]!.shipping_checked_at === undefined)
      throw new Error("Falta aplicar a atualização da base de dados 20261216010000_supplier_shipping.sql.");
    const { ADAPTERS } = await import("@/server/suppliers");
    const started = Date.now();
    const out = { updated: 0, noShipping: 0, unsupported: 0, failed: 0, skipped: 0, errors: [] as string[] };
    for (const l of links ?? []) {
      // "Os que faltam": ainda sem valor de portes (por consultar ou sem envio da última vez).
      if (data.onlyMissing && l.shipping_cost !== null) continue;
      // Margem para a função do servidor (máx. 300 s): o resto fica para a próxima vez.
      if (Date.now() - started > 240_000) {
        out.skipped++;
        continue;
      }
      const key = (l.suppliers as unknown as { provider_key: string | null } | null)?.provider_key;
      const adapter = key ? ADAPTERS[key as keyof typeof ADAPTERS] : undefined;
      if (!adapter?.fetchShipping || !adapter.configured()) {
        out.unsupported++;
        continue;
      }
      const variants = Array.isArray(l.external_variants)
        ? (l.external_variants as { id?: string; available?: boolean }[])
        : [];
      const v = variants.find((x) => x.available && x.id) ?? variants.find((x) => x.id);
      const r = await lookupShipping(adapter, l.external_product_id!, v?.id ?? null);
      if (!r.shipping && r.shippingNote?.startsWith("Portes por consultar")) {
        out.failed++;
        if (out.errors.length < 5) out.errors.push(r.shippingNote);
        continue;
      }
      const { error: e2 } = await db
        .from("product_supplier_links")
        .update(shippingColumns(r.shipping))
        .eq("id", l.id);
      if (e2) {
        out.failed++;
        if (out.errors.length < 5) out.errors.push(e2.message);
      } else if (r.shipping) out.updated++;
      else out.noShipping++;
    }
    return out;
  });

/** Quanto custa ao fornecedor enviar cada produto publicado para um país. Só consulta, não grava. */
export const quoteCountryShipping = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ country: z.enum(COUNTRY_CODES) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { quoteCountry } = await import("@/server/supplier-sync");
    return quoteCountry(context.supabase, data.country);
  });
