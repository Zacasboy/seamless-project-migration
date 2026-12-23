// Sincronização de stock com os fornecedores e verificação antes de confirmar encomendas.
// Recebe um cliente Supabase com permissões de escrita (sessão de administrador ou service role).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, SupplierVariantRef } from "@/integrations/supabase/types";
import { countryName } from "@/lib/countries";
import { chunks, groupBy, runLimited } from "./batch";
import { canon, variantsFor } from "./variant-match";
import { ADAPTERS, type ProviderKey, type StockResult } from "./suppliers";

type Db = SupabaseClient<Database>;

export type SyncSummary = {
  checked: number;
  outOfStock: number;
  /** Artigos que o fornecedor não confirmou, mesmo à segunda tentativa. */
  failed: number;
  /** Artigos a que não se chegou (falta de tempo ou ligação interrompida). */
  skipped: number;
  errors: { provider: string; message: string }[];
};

/** Estado do produto a partir das variantes: esgotado só quando nenhuma está disponível. */
export function productStockStatus(variants: SupplierVariantRef[]) {
  if (variants.length === 0) return "unknown" as const;
  if (variants.every((v) => !v.available)) return "out_of_stock" as const;
  const known = variants.filter((v) => v.available && v.stock !== null);
  if (known.length && known.reduce((t, v) => t + (v.stock ?? 0), 0) < 5)
    return "low_stock" as const;
  return "in_stock" as const;
}

/** Junta o stock novo às variantes guardadas (mantém tamanho e cor; a fotografia só muda se vier uma nova). */
export function mergeStock(
  saved: SupplierVariantRef[],
  fresh: StockResult["variants"],
): SupplierVariantRef[] {
  const byId = new Map(fresh.map((v) => [v.id, v]));
  if (saved.length === 0)
    return fresh.map((v) => ({
      id: v.id,
      sku: v.sku,
      size: null,
      color: null,
      stock: v.stock,
      available: v.available,
      ...(v.image ? { image: v.image } : {}),
    }));
  return saved.map((v) => {
    const f = byId.get(v.id);
    // Variante que o fornecedor deixou de devolver: deixou de existir.
    return f
      ? { ...v, stock: f.stock, available: f.available, ...(f.image ? { image: f.image } : {}) }
      : { ...v, stock: 0, available: false };
  });
}

/** Estado da ligação quando o fornecedor deixou de vender o produto. */
export const DISCONTINUED = "discontinued";

type Tables = Database["public"]["Tables"];
type LinkWrite = { id: string; values: Tables["product_supplier_links"]["Update"] };
type ProductWrite = { id: string; values: Tables["products"]["Update"] };

/**
 * Grava o resultado da sincronização: um pedido por cada conjunto de valores iguais, em vez de
 * dois por produto. Só as ligações cujas variantes mudaram têm valores próprios.
 * Devolve a primeira falha de escrita: um stock que não ficou gravado não conta como verificado.
 */
async function saveStock(
  db: Db,
  links: LinkWrite[],
  products: ProductWrite[],
): Promise<string | null> {
  const grouped = <T extends { id: string; values: object }>(rows: T[]) =>
    [...groupBy(rows, (r) => JSON.stringify(r.values)).values()].flatMap((g) =>
      chunks(g.map((r) => r.id)).map((ids) => ({ values: g[0]!.values as T["values"], ids })),
    );
  let failure: string | null = null;
  const run = async (write: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await write;
    if (error) failure ??= error.message;
  };
  // Primeiro os produtos (o que a loja mostra); só depois a data da verificação.
  await runLimited(
    grouped(products).map(
      ({ values, ids }) =>
        () =>
          run(db.from("products").update(values).in("id", ids)),
    ),
  );
  if (failure) return failure;
  await runLimited(
    grouped(links).map(
      ({ values, ids }) =>
        () =>
          run(db.from("product_supplier_links").update(values).in("id", ids)),
    ),
  );
  return failure;
}

const LINK_COLUMNS =
  "id, product_id, external_product_id, external_variants, availability_status, last_checked_at, suppliers(provider_key), products(title)";

type Link = {
  id: string;
  product_id: string;
  external_product_id: string | null;
  external_variants: unknown;
  availability_status: string;
  suppliers: unknown;
  products: unknown;
};

const providerOf = (l: Link) => {
  const key = (l.suppliers as { provider_key: string | null } | null)?.provider_key;
  return key && key in ADAPTERS ? (key as ProviderKey) : null;
};
const titleOf = (l: Link) =>
  (l.products as { title?: string } | null)?.title ?? l.external_product_id ?? "";

/** Resposta que não confirma nada: falhou, não veio, ou veio sem variantes. */
function stockFailure(r: StockResult | undefined): string | null {
  if (!r) return "o fornecedor não devolveu este artigo";
  if (r.error) return r.error;
  if (!r.gone && r.variants.length === 0) return "o fornecedor respondeu sem variantes";
  return null;
}

/** Grava as respostas do fornecedor e diz que ligações ficaram por confirmar. */
async function applyStock(db: Db, list: Link[], results: StockResult[]) {
  const now = new Date().toISOString();
  const byExternalId = new Map(results.map((r) => [r.externalId, r]));
  const linkWrites: LinkWrite[] = [];
  const productWrites: ProductWrite[] = [];
  const notices: string[] = [];
  const failed: { link: Link; message: string }[] = [];
  let checked = 0;
  let outOfStock = 0;
  for (const l of list) {
    const r = byExternalId.get(l.external_product_id!);
    const failure = stockFailure(r);
    if (!r || failure) {
      // Só este produto falhou: mantém o stock e a data da última verificação que resultou.
      const message = failure ?? "sem resposta";
      failed.push({ link: l, message });
      linkWrites.push({ id: l.id, values: { last_error: message.slice(0, 500) } });
      continue;
    }
    // Deixou de estar à venda: todas as variantes ficam esgotadas.
    const merged = mergeStock(
      (l.external_variants as SupplierVariantRef[]) ?? [],
      r.gone ? [] : r.variants,
    );
    const status = r.gone ? ("out_of_stock" as const) : productStockStatus(merged);
    if (r.gone && l.availability_status !== DISCONTINUED)
      notices.push(
        `«${titleOf(l)}» deixou de estar à venda e foi retirado da loja (veja Produtos → Retirados pelo fornecedor)`,
      );
    if (!r.gone && l.availability_status === DISCONTINUED)
      notices.push(
        `«${titleOf(l)}» voltou a estar à venda no fornecedor; continua fora da loja até o publicar`,
      );
    checked++;
    if (status === "out_of_stock") outOfStock++;
    const same = JSON.stringify(merged) === JSON.stringify(l.external_variants);
    linkWrites.push({
      id: l.id,
      values: {
        // Variantes iguais às guardadas não se voltam a gravar.
        ...(same ? {} : { external_variants: merged }),
        availability_status: r.gone ? DISCONTINUED : status,
        last_checked_at: now,
        last_error: r.gone ? "Deixou de estar à venda no fornecedor (Portugal)." : null,
      },
    });
    // Retirado pelo fornecedor: sai da loja (despublicado) e fica para o administrador decidir.
    productWrites.push({
      id: l.product_id,
      values: r.gone ? { stock_status: status, published: false } : { stock_status: status },
    });
  }
  const writeError = await saveStock(db, linkWrites, productWrites);
  return { now, checked, outOfStock, notices, failed, writeError };
}

/** Produtos por pedido ao fornecedor: cada grupo fica gravado antes de começar o seguinte. */
const SYNC_BATCH = 20;
/** Margem para a função do servidor (máx. 300 s), que ainda verifica os canais a seguir. */
const SYNC_BUDGET_MS = 200_000;

export async function syncSupplierStock(
  db: Db,
  onlyProductIds?: string[],
  budgetMs = SYNC_BUDGET_MS,
): Promise<SyncSummary> {
  let q = db
    .from("product_supplier_links")
    .select(LINK_COLUMNS)
    .not("external_product_id", "is", null)
    // Os que estão há mais tempo por verificar vão primeiro, caso o tempo não chegue para todos.
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .limit(1000);
  if (onlyProductIds?.length) q = q.in("product_id", onlyProductIds);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const links = (data ?? []) as Link[];

  const summary: SyncSummary = { checked: 0, outOfStock: 0, failed: 0, skipped: 0, errors: [] };
  const deadline = Date.now() + budgetMs;

  // Cada fornecedor tem a sua fila de pedidos: um lento não atrasa os outros.
  const syncProvider = async (key: ProviderKey, list: Link[]) => {
    const adapter = ADAPTERS[key];
    const report = (message: string) => summary.errors.push({ provider: adapter.name, message });
    if (!adapter.configured()) {
      summary.failed += list.length;
      report(`Faltam as variáveis ${adapter.env.join(", ")}`);
      return;
    }
    let checkedAt: string | null = null;
    let stopped: string | null = null;
    let skipped = 0;
    let failed: { link: Link; message: string }[] = [];

    const pass = async (rows: Link[]) => {
      const batches = chunks(rows, SYNC_BATCH);
      for (const [i, batch] of batches.entries()) {
        const rest = batches.slice(i).flat();
        if (stopped !== null || Date.now() > deadline) {
          skipped += rest.length;
          return;
        }
        try {
          const results = await adapter.fetchStock(batch.map((l) => l.external_product_id!));
          const r = await applyStock(db, batch, results);
          r.notices.forEach(report);
          if (r.writeError) throw new Error(`não foi possível gravar o stock: ${r.writeError}`);
          summary.checked += r.checked;
          summary.outOfStock += r.outOfStock;
          if (r.checked) checkedAt = r.now;
          failed.push(...r.failed);
        } catch (e) {
          // Conta, ligação ou base de dados: afeta todos os produtos, pára e avisa.
          stopped = e instanceof Error ? e.message : "Erro inesperado";
          skipped += rest.length;
          return;
        }
      }
    };

    await pass(list);
    // Falhas pontuais (limite de pedidos, rede): uma segunda tentativa no fim.
    if (failed.length && stopped === null && Date.now() < deadline) {
      const again = failed;
      failed = [];
      await pass(again.map((f) => f.link));
    }

    for (const f of failed) report(`${titleOf(f.link)}: ${f.message}`);
    if (stopped !== null) report(stopped);
    else if (skipped)
      report(`${skipped} artigos ficaram por verificar por falta de tempo. Sincronize de novo.`);
    summary.failed += failed.length;
    summary.skipped += skipped;

    const problem =
      stopped ??
      (failed.length || skipped
        ? `${failed.length + skipped} de ${list.length} artigos por confirmar${failed[0] ? ` (${titleOf(failed[0].link)}: ${failed[0].message})` : ""}.`
        : null);
    await db
      .from("suppliers")
      .update({
        ...(checkedAt ? { last_synced_at: checkedAt } : {}),
        last_sync_error: problem?.slice(0, 500) ?? null,
      })
      .eq("provider_key", key);
  };

  const byProvider = groupBy(
    links.filter((l) => providerOf(l)),
    (l) => providerOf(l)!,
  );
  await Promise.all([...byProvider].map(([key, list]) => syncProvider(key as ProviderKey, list)));
  return summary;
}

export type OrderLine = {
  product_id: string;
  size?: string | null | undefined;
  color?: string | null | undefined;
  quantity: number;
};

export type LineState =
  | "ok"
  | "missing" // o artigo, a cor ou o tamanho não existe (ou deixou de existir)
  | "sold_out"
  | "insufficient" // existe, mas não na quantidade pedida
  | "choose" // falta escolher a cor ou o tamanho
  | "unverified"; // não foi possível confirmar

export type LineCheck = OrderLine & {
  title: string;
  state: LineState;
  /** Unidades que o fornecedor tem da variante; null = não indica. */
  available: number | null;
};

type ProductInfo = {
  id: string;
  title: string;
  published: boolean;
  stock_status: string;
  size_options: string[] | null;
  color_options: string[] | null;
};

/** Avalia uma linha contra a resposta em tempo real de um fornecedor. */
export function checkLine(
  line: OrderLine,
  product: Pick<ProductInfo, "size_options" | "color_options">,
  saved: SupplierVariantRef[],
  stock: StockResult | undefined,
): { state: LineState; available: number | null } {
  if (stock?.gone) return { state: "missing", available: 0 };
  if (!stock || stockFailure(stock)) return { state: "unverified", available: null };
  const wanted = variantsFor(product, saved, line);
  if (wanted.length === 0) return { state: "missing", available: 0 };
  const fresh = new Map(stock.variants.map((v) => [v.id, v]));
  const pool = wanted.flatMap((v) => fresh.get(v.id) ?? []);
  if (pool.length === 0) return { state: "missing", available: 0 };
  const open = pool.filter((v) => v.available);
  if (open.length === 0) return { state: "sold_out", available: 0 };
  if (open.some((v) => v.stock === null)) return { state: "ok", available: null };
  const most = Math.max(...open.map((v) => v.stock!));
  return { state: most >= line.quantity ? "ok" : "insufficient", available: most };
}

/** Tempo de espera pelo fornecedor no checkout: os pedidos vão em fila, um por artigo. */
const waitFor = (products: number) => Math.min(60_000, 15_000 + products * 2_500);

/**
 * Confirma no fornecedor, em tempo real, que cada linha existe na cor e no tamanho escolhidos e
 * que há unidades suficientes. O que não se conseguir confirmar fica "unverified": quem chama
 * decide, e o checkout não aceita. As respostas ficam gravadas, por isso a loja também se atualiza.
 */
export async function verifyLines(
  db: Db,
  lines: OrderLine[],
  opts: { requirePublished?: boolean; timeoutMs?: number } = {},
): Promise<LineCheck[]> {
  const ids = [...new Set(lines.map((l) => l.product_id))];
  const [products, linkRows] = await Promise.all([
    db
      .from("products")
      .select("id, title, published, stock_status, size_options, color_options")
      .in("id", ids),
    db
      .from("product_supplier_links")
      .select(LINK_COLUMNS)
      .not("external_product_id", "is", null)
      .in("product_id", ids),
  ]);
  if (products.error) throw new Error(products.error.message);
  if (linkRows.error) throw new Error(linkRows.error.message);
  const byId = new Map(((products.data ?? []) as ProductInfo[]).map((p) => [p.id, p]));
  const links = ((linkRows.data ?? []) as Link[]).filter((l) => providerOf(l));

  const answers = new Map<string, StockResult>(); // por ligação
  const timeoutMs = opts.timeoutMs ?? waitFor(links.length);
  await Promise.all(
    [...groupBy(links, (l) => providerOf(l)!)].map(async ([key, list]) => {
      const adapter = ADAPTERS[key as ProviderKey];
      if (!adapter.configured()) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const results = await Promise.race([
          adapter.fetchStock([...new Set(list.map((l) => l.external_product_id!))]),
          new Promise<never>((_, rej) => {
            timer = setTimeout(() => rej(new Error("tempo esgotado")), timeoutMs);
          }),
        ]);
        const byExternalId = new Map(results.map((r) => [r.externalId, r]));
        for (const l of list) {
          const r = byExternalId.get(l.external_product_id!);
          if (r) answers.set(l.id, r);
        }
        // Falhar a gravar não muda a resposta do fornecedor.
        const saved = await applyStock(db, list, results);
        if (saved.writeError) console.error("[verificar stock] gravar", saved.writeError);
      } catch (e) {
        console.error(`[verificar stock] ${adapter.name}:`, (e as Error).message);
      } finally {
        clearTimeout(timer);
      }
    }),
  );

  // A mesma variante em duas linhas conta junta.
  const keyOf = (l: OrderLine) => [l.product_id, canon(l.size), canon(l.color)].join("|");
  const totals = new Map<string, number>();
  for (const l of lines) totals.set(keyOf(l), (totals.get(keyOf(l)) ?? 0) + l.quantity);

  const RANK: LineState[] = ["ok", "insufficient", "unverified", "sold_out", "missing"];
  return lines.map((line) => {
    const p = byId.get(line.product_id);
    const result = (state: LineState, available: number | null = null): LineCheck => ({
      ...line,
      title: p?.title ?? "Artigo",
      state,
      available,
    });
    if (!p || (opts.requirePublished && !p.published)) return result("missing", 0);
    const sizes = p.size_options ?? [];
    const colors = p.color_options ?? [];
    if ((sizes.length > 0 && !line.size) || (colors.length > 1 && !line.color))
      return result("choose");
    const has = (list: string[], v: string | null | undefined) =>
      !v || list.some((x) => canon(x) === canon(v));
    if (opts.requirePublished && (!has(sizes, line.size) || !has(colors, line.color)))
      return result("missing", 0);

    const mine = links.filter((l) => l.product_id === line.product_id);
    if (mine.length === 0) {
      // Stock próprio: vale o estado posto à mão no painel; "por confirmar" não chega.
      if (p.stock_status === "out_of_stock") return result("sold_out", 0);
      return result(p.stock_status === "unknown" ? "unverified" : "ok");
    }
    const wanted = {
      ...line,
      color: line.color || (colors.length === 1 ? colors[0] : null),
      quantity: totals.get(keyOf(line))!,
    };
    const best = mine
      .map((l) =>
        checkLine(
          wanted,
          p,
          (l.external_variants as SupplierVariantRef[]) ?? [],
          answers.get(l.id),
        ),
      )
      .sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state))[0]!;
    return result(best.state, best.available);
  });
}

/** Mensagem para o cliente quando há linhas que não podem ser encomendadas; null = tudo confirmado. */
export function orderBlockMessage(checks: LineCheck[]): string | null {
  const bad = checks.filter((c) => c.state !== "ok");
  if (bad.length === 0) return null;
  const name = (c: LineCheck) => {
    const detail = [c.color, c.size].filter(Boolean).join(", ");
    return `«${c.title}»${detail ? ` (${detail})` : ""}`;
  };
  const text: Record<Exclude<LineState, "ok">, (c: LineCheck) => string> = {
    missing: (c) => `${name(c)} já não está disponível nesta opção.`,
    sold_out: (c) => `${name(c)} esgotou.`,
    insufficient: (c) =>
      `${name(c)} só tem ${c.available} ${c.available === 1 ? "unidade disponível" : "unidades disponíveis"}.`,
    choose: (c) => `Escolha a cor e o tamanho de ${name(c)} na página do artigo.`,
    unverified: (c) => `Não conseguimos confirmar agora se ${name(c)} está disponível.`,
  };
  const parts = [...new Set(bad.map((c) => text[c.state as Exclude<LineState, "ok">](c)))];
  const next = bad.every((c) => c.state === "unverified")
    ? "Tente de novo dentro de alguns minutos."
    : "Reveja o carrinho antes de continuar.";
  return `${parts.join(" ")} ${next}`;
}

/** Primeira variante disponível (ou a primeira que houver), para consultar os portes. */
const sampleVariant = (l: Link) => {
  const variants = Array.isArray(l.external_variants)
    ? (l.external_variants as SupplierVariantRef[])
    : [];
  return (variants.find((v) => v.available && v.id) ?? variants.find((v) => v.id))?.id ?? null;
};

/** Artigos que o fornecedor não entrega no país, em mensagem para o cliente; null = todos entregam. */
export async function undeliverableMessage(
  db: Db,
  items: { product_id: string }[],
  country: string,
): Promise<string | null> {
  const { data, error } = await db
    .from("product_supplier_links")
    .select(LINK_COLUMNS)
    .not("external_product_id", "is", null)
    .in("product_id", [...new Set(items.map((i) => i.product_id))]);
  if (error) throw new Error(error.message);
  const byProduct = groupBy((data ?? []) as Link[], (l) => l.product_id);
  const refused = await Promise.all(
    [...byProduct.values()].map(async (links) => {
      for (const l of links) {
        const key = providerOf(l);
        const adapter = key ? ADAPTERS[key] : null;
        // Fornecedor sem consulta de portes: não há como saber, por isso não se aceita.
        if (!adapter?.fetchShipping || !adapter.configured()) continue;
        if (await adapter.fetchShipping(l.external_product_id!, sampleVariant(l), country))
          return null;
      }
      return `«${titleOf(links[0]!)}»`;
    }),
  );
  const names = refused.filter(Boolean);
  if (names.length === 0) return null;
  return `${names.join(", ")} não ${names.length === 1 ? "pode" : "podem"} ser ${names.length === 1 ? "entregue" : "entregues"} em ${countryName(country)}. Reveja o carrinho antes de continuar.`;
}

export type CountryQuote = {
  title: string;
  cost: number | null; // null = o fornecedor não entrega lá
  currency: string | null;
  daysMax: number | null;
};

/** Custo de envio de cada produto publicado para um país, para decidir os portes a cobrar. */
export async function quoteCountry(
  db: Db,
  country: string,
  timeoutMs = 240_000,
): Promise<{ quotes: CountryQuote[]; failed: number }> {
  const { data, error } = await db
    .from("product_supplier_links")
    .select(
      "id, product_id, external_product_id, external_variants, availability_status, last_checked_at, suppliers(provider_key), products!inner(title,published)",
    )
    .eq("products.published", true)
    .not("external_product_id", "is", null);
  if (error) throw new Error(error.message);
  const deadline = Date.now() + timeoutMs;
  const quotes: CountryQuote[] = [];
  let failed = 0;
  const links = ((data ?? []) as unknown as Link[]).filter((l) => providerOf(l));
  await Promise.all(
    [...groupBy(links, (l) => providerOf(l)!)].map(async ([key, list]) => {
      const adapter = ADAPTERS[key as ProviderKey];
      for (const l of list) {
        if (!adapter.fetchShipping || !adapter.configured() || Date.now() > deadline) {
          failed++;
          continue;
        }
        try {
          const s = await adapter.fetchShipping(l.external_product_id!, sampleVariant(l), country);
          quotes.push({
            title: titleOf(l),
            cost: s?.cost ?? null,
            currency: s?.currency ?? null,
            daysMax: s?.daysMax ?? null,
          });
        } catch (e) {
          failed++;
          console.error(`[portes ${country}] ${adapter.name}:`, (e as Error).message);
        }
      }
    }),
  );
  return { quotes, failed };
}
