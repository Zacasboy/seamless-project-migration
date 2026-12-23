// Contrato comum dos fornecedores ligados por API.
// Só corre no servidor: as chaves vêm de variáveis de ambiente e nunca chegam ao browser.

export type ProviderKey = "cj" | "printful" | "bigbuy" | "brandsgateway" | "aliexpress";

export type SupplierVariant = {
  id: string; // id da variante no fornecedor
  sku: string | null;
  size: string | null;
  color: string | null;
  cost: number | null; // preço de compra, na moeda do fornecedor
  suggestedPrice: number | null; // preço de venda sugerido pelo fornecedor, se existir
  stock: number | null; // unidades; null = desconhecido
  available: boolean;
  /** Fotografia desta variante (normalmente uma por cor), só https; ausente se o fornecedor não a der. */
  image?: string;
};

export type SupplierProduct = {
  provider: ProviderKey;
  externalId: string;
  url: string | null;
  title: string;
  description: string;
  images: string[]; // só https
  categoryHint: string;
  currency: string;
  variants: SupplierVariant[];
  /** Ficha técnica do fornecedor (ex.: "Upper Material": "Suede"). */
  specs?: { name: string; value: string }[];
};

/** Envio do fornecedor para Portugal (1 unidade), a opção mais barata. */
export type SupplierShipping = {
  cost: number; // 0 = portes grátis
  currency: string;
  method: string | null; // transportadora/serviço, ex.: "CJPacket Ordinary"
  daysMin: number | null;
  daysMax: number | null;
};

export type StockResult = {
  externalId: string;
  variants: Pick<SupplierVariant, "id" | "sku" | "stock" | "available" | "image">[];
  /** O fornecedor diz que o produto deixou de estar à venda (para Portugal): fica esgotado. */
  gone?: boolean;
  /** Falha só deste produto: o stock guardado mantém-se e os outros produtos sincronizam na mesma. */
  error?: string;
};

export interface SupplierAdapter {
  key: ProviderKey;
  name: string;
  /** Variáveis de ambiente necessárias, para mostrar no painel. */
  env: string[];
  configured(): boolean;
  /** Extrai o id do produto de um link ou de uma referência colada. Nunca faz pedidos ao link. */
  parseRef(input: string): string | null;
  fetchProduct(externalId: string): Promise<SupplierProduct>;
  fetchStock(externalIds: string[]): Promise<StockResult[]>;
  /**
   * Custo de envio de 1 unidade para o país (Portugal, se não for dito), a opção mais barata.
   * null = o fornecedor não indica ou não envia para lá. Só alguns fornecedores têm esta consulta.
   */
  fetchShipping?(
    externalId: string,
    variantId: string | null,
    country?: string,
  ): Promise<SupplierShipping | null>;
  /** Pedido leve para confirmar que as credenciais funcionam (pode devolver um detalhe, ex.: a loja). */
  ping(): Promise<void | string | undefined>;
}

export class SupplierError extends Error {
  constructor(
    message: string,
    public provider: ProviderKey,
    public status?: number,
  ) {
    super(message);
  }
}

export const httpsOnly = (urls: (string | null | undefined)[]) => [
  ...new Set(
    urls.filter((u): u is string => !!u && /^https:\/\/\S+$/i.test(u.trim())).map((u) => u.trim()),
  ),
];

/** Campo `image` de uma variante: só existe quando o fornecedor dá um endereço https válido. */
export const variantImage = (url: string | null | undefined): { image?: string } => {
  const [image] = httpsOnly([url]);
  return image ? { image } : {};
};

export const toNumber = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

/**
 * Consulta o stock produto a produto: a falha de um não impede os outros.
 * `fatal` diz que erros afetam a conta toda (credenciais) e param a consulta.
 */
export async function stockEach(
  ids: string[],
  one: (id: string) => Promise<StockResult>,
  opts: { fatal?: (message: string) => boolean; gone?: (message: string) => boolean } = {},
): Promise<StockResult[]> {
  const out: StockResult[] = [];
  for (const id of ids) {
    try {
      out.push(await one(id));
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      const status = e instanceof SupplierError ? e.status : undefined;
      if (status === 401 || status === 403 || opts.fatal?.(message)) throw e;
      out.push({
        externalId: id,
        variants: [],
        ...(opts.gone?.(message) ? { gone: true } : { error: message }),
      });
    }
  }
  return out;
}

/** Opção mais barata (portes grátis primeiro); em empate, a mais rápida. */
export function cheapestShipping(options: SupplierShipping[]): SupplierShipping | null {
  const ok = options.filter((o) => Number.isFinite(o.cost) && o.cost >= 0);
  ok.sort((a, b) => a.cost - b.cost || (a.daysMax ?? 999) - (b.daysMax ?? 999));
  return ok[0] ?? null;
}

/** "7-13", "7–13 dias", "10" → dias mínimo e máximo. */
export function parseDays(v: unknown): { daysMin: number | null; daysMax: number | null } {
  const nums =
    String(v ?? "")
      .match(/\d+/g)
      ?.map(Number) ?? [];
  if (!nums.length) return { daysMin: null, daysMax: null };
  return { daysMin: Math.min(...nums), daysMax: Math.max(...nums) };
}

const SIZE =
  /^(xxs|xs|s|m|l|xl|xxl|xxxl|2xl|3xl|4xl|one size|única|unica|\d{2}(\.5)?|\d{2}-\d{2})$/i;

/** Separa "Black-XL" / "XL / Black" / "Preto 38" em cor e tamanho. */
export function splitVariantName(name: string | null | undefined): {
  size: string | null;
  color: string | null;
} {
  if (!name) return { size: null, color: null };
  const parts = name
    .split(/\s*[-/|,]\s*|\s+(?=\d{2}\b)/)
    .map((p) => p.trim())
    .filter(Boolean);
  const size = parts.find((p) => SIZE.test(p)) ?? null;
  const color = parts.filter((p) => p !== size).join(" ") || null;
  return { size, color };
}

/** Pedido JSON com tempo limite; erros do fornecedor ficam com mensagem legível. */
export async function getJson<T>(
  provider: ProviderKey,
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 12_000);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, redirect: "error" });
    const text = await res.text();
    if (!res.ok)
      throw new SupplierError(`O fornecedor respondeu ${res.status}`, provider, res.status);
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new SupplierError("Resposta do fornecedor em formato inesperado", provider);
    }
  } catch (e) {
    if (e instanceof SupplierError) throw e;
    if ((e as Error).name === "AbortError")
      throw new SupplierError("O fornecedor demorou demasiado a responder", provider);
    throw new SupplierError("Não foi possível contactar o fornecedor", provider);
  } finally {
    clearTimeout(t);
  }
}
