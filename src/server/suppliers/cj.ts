// CJDropshipping — API 2.0 (developers.cjdropshipping.com).
// Autenticação: POST /authentication/getAccessToken com a API Key; o token dura 180 dias.
// Limite: 1 pedido por segundo; os pedidos são postos em fila.
import {
  SupplierError,
  getJson,
  httpsOnly,
  cheapestShipping,
  parseDays,
  splitVariantName,
  stockEach,
  toNumber,
  variantImage,
  type SupplierShipping,
  type StockResult,
  type SupplierAdapter,
  type SupplierProduct,
} from "./types";

const BASE = "https://developers.cjdropshipping.com/api2.0/v1";
const env = (k: string) => process.env[k]?.trim() || "";

type CjResponse<T> = { code: number; result: boolean; message: string; data: T };

let token: { value: string; expires: number } | null = null;
let queue: Promise<unknown> = Promise.resolve();
let last = 0;

// Garante 1 pedido por segundo para respeitar o limite da CJ.
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = last + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    return fn();
  });
  queue = run.catch(() => undefined);
  return run;
}

let pendingToken: Promise<string> | null = null;

// Nunca chamar dentro de throttled(): o pedido do token entra na mesma fila
// e ficaria à espera do pedido que o chamou (bloqueio sem fim).
function accessToken(): Promise<string> {
  if (token && token.expires > Date.now() + 60_000) return Promise.resolve(token.value);
  pendingToken ??= requestToken().finally(() => {
    pendingToken = null;
  });
  return pendingToken;
}

async function requestToken(): Promise<string> {
  const res = await throttled(() =>
    getJson<CjResponse<{ accessToken: string; accessTokenExpiryDate: string }>>(
      "cj",
      `${BASE}/authentication/getAccessToken`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: env("CJ_API_KEY") }),
      },
    ),
  );
  if (!res.result || !res.data?.accessToken)
    throw new SupplierError(`CJ recusou a chave de API: ${res.message}`, "cj");
  const exp = Date.parse(res.data.accessTokenExpiryDate);
  token = {
    value: res.data.accessToken,
    expires: Number.isFinite(exp) ? exp : Date.now() + 24 * 3600_000,
  };
  return token.value;
}

async function cj<T>(path: string, body?: unknown): Promise<T> {
  const call = async () => {
    const tok = await accessToken(); // fora da fila (ver accessToken)
    return throttled(() =>
      getJson<CjResponse<T>>("cj", `${BASE}${path}`, {
        headers: {
          "CJ-Access-Token": tok,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        ...(body !== undefined ? { method: "POST", body: JSON.stringify(body) } : {}),
      }),
    );
  };
  let res = await call();
  if (res.code === 1600001 || res.code === 401) {
    token = null; // token inválido: pede um novo uma vez
    res = await call();
  }
  if (!res.result) throw new SupplierError(`CJ: ${res.message}`, "cj");
  return res.data;
}

type CjInventory = { countryCode: string; totalInventory?: number; totalInventoryNum?: number };
type CjVariant = {
  vid: string;
  variantSku?: string;
  variantKey?: string;
  variantNameEn?: string;
  variantSellPrice?: number | string;
  variantSugSellPrice?: number | string;
  variantImage?: string;
  inventories?: CjInventory[];
};
type CjProduct = {
  pid: string;
  productNameEn?: string;
  productName?: string;
  productSku?: string;
  bigImage?: string;
  productImageSet?: string[] | string;
  description?: string;
  categoryName?: string;
  sellPrice?: number | string;
  variants?: CjVariant[];
  materialNameEn?: string | string[];
};

const sumInventory = (raw: CjInventory[] | CjInventory | undefined | null) => {
  const inv = raw ? (Array.isArray(raw) ? raw : [raw]) : [];
  return inv.length
    ? inv.reduce((t, i) => t + (toNumber(i.totalInventory ?? i.totalInventoryNum) ?? 0), 0)
    : null;
};

export function mapCjProduct(p: CjProduct): SupplierProduct {
  const set = Array.isArray(p.productImageSet)
    ? p.productImageSet
    : typeof p.productImageSet === "string"
      ? p.productImageSet.split(",")
      : [];
  return {
    provider: "cj",
    externalId: p.pid,
    url: null,
    title: (p.productNameEn || p.productName || "").trim(),
    description: p.description ?? "",
    images: httpsOnly([p.bigImage, ...set]),
    categoryHint: p.categoryName ?? "",
    currency: "USD",
    specs: [p.materialNameEn]
      .flat()
      .filter((m): m is string => !!m && typeof m === "string")
      .map((m) => ({ name: "Material", value: m.replace(/[[\]"]/g, "").trim() }))
      .filter((x) => x.value),
    variants: (p.variants ?? []).map((v) => {
      const stock = sumInventory(v.inventories);
      return {
        id: v.vid,
        sku: v.variantSku ?? null,
        ...splitVariantName(v.variantKey || v.variantNameEn),
        cost: toNumber(v.variantSellPrice ?? p.sellPrice),
        suggestedPrice: toNumber(v.variantSugSellPrice),
        stock,
        available: stock === null ? true : stock > 0,
        ...variantImage(v.variantImage),
      };
    }),
  };
}

type CjFreight = {
  logisticName?: string;
  logisticAging?: string;
  logisticPrice?: number | string;
  totalPostageFee?: number | string;
};

/** Opções de /logistic/freightCalculate → envio mais barato (USD). */
export function mapCjFreight(options: CjFreight[] | null | undefined): SupplierShipping | null {
  return cheapestShipping(
    (options ?? []).flatMap((o) => {
      const cost = toNumber(o.logisticPrice ?? o.totalPostageFee);
      return cost === null
        ? []
        : [
            {
              cost,
              currency: "USD",
              method: o.logisticName?.trim() || null,
              ...parseDays(o.logisticAging),
            },
          ];
    }),
  );
}

export const cjAdapter: SupplierAdapter = {
  key: "cj",
  name: "CJDropshipping",
  env: ["CJ_API_KEY"],
  configured: () => !!env("CJ_API_KEY"),
  parseRef(input) {
    const s = input.trim();
    // Link de produto: cjdropshipping.com/product/<nome>-p-<pid>.html
    try {
      const u = new URL(s);
      if (!/(^|\.)cjdropshipping\.com$/i.test(u.hostname)) return null;
      const m = u.pathname.match(/-p-([0-9A-Za-z-]{10,64})\.html$/);
      return m ? m[1]! : (u.searchParams.get("pid") ?? u.searchParams.get("id"));
    } catch {
      // Id ou referência colados diretamente
      return /^[0-9A-Za-z-]{10,64}$/.test(s) ? s : null;
    }
  },
  async fetchProduct(id) {
    const isSku = /^CJ[A-Z0-9]+$/i.test(id);
    const p = await cj<CjProduct>(
      `/product/query?${isSku ? "productSku" : "pid"}=${encodeURIComponent(id)}`,
    );
    if (!p?.pid) throw new SupplierError("Produto não encontrado na CJ", "cj", 404);
    return mapCjProduct(p);
  },
  async fetchShipping(pid, vid, country = "PT") {
    // A consulta de portes pede uma variante; sem ela, usa a primeira do produto.
    let variant = vid;
    if (!variant) {
      const p = await cj<CjProduct>(`/product/query?pid=${encodeURIComponent(pid)}`);
      variant = p?.variants?.[0]?.vid ?? null;
    }
    if (!variant) return null;
    const options = await cj<CjFreight[]>("/logistic/freightCalculate", {
      startCountryCode: "CN",
      endCountryCode: country,
      products: [{ quantity: 1, vid: variant }],
    });
    return mapCjFreight(options);
  },
  async ping() {
    // Pedido leve com o token em cache; só pede um novo se não houver.
    await accessToken();
  },
  fetchStock: (ids) =>
    stockEach(ids, cjStock, {
      fatal: (m) => /chave de API|access.?token|api.?key|unauthori[sz]ed/i.test(m),
      gone: (m) => /not[\s_]*(found|exist)|removed|off.?shel|delisted/i.test(m),
    }),
};

type CjStock = { vid: string; inventory?: CjInventory[] | CjInventory };

/** Unidades por variante. Sem quantidades não há confirmação: é um erro, não "disponível". */
export function cjStockResult(pid: string, rows: CjStock[]): StockResult {
  if (rows.every((v) => sumInventory(v.inventory) === null))
    throw new SupplierError("a CJ não indicou as quantidades", "cj");
  return {
    externalId: pid,
    variants: rows.map((v) => {
      const stock = sumInventory(v.inventory) ?? 0;
      return { id: v.vid, sku: null, stock, available: stock > 0 };
    }),
  };
}

async function cjStock(pid: string): Promise<StockResult> {
  const id = encodeURIComponent(pid);
  try {
    const d = await cj<{ variantInventories?: CjStock[] } | null>(
      `/product/stock/getInventoryByPid?pid=${id}`,
    );
    return cjStockResult(pid, d?.variantInventories ?? []);
  } catch (e) {
    if (e instanceof SupplierError && (e.status === 401 || e.status === 403)) throw e;
    // Alternativa: a ficha do produto também traz as quantidades por variante.
    const p = await cj<CjProduct>(`/product/query?pid=${id}&features=enable_inventory`);
    return cjStockResult(
      pid,
      (p?.variants ?? []).map((v) => ({
        vid: v.vid,
        ...(v.inventories ? { inventory: v.inventories } : {}),
      })),
    );
  }
}

/** Só para testes: limpa o token em memória. */
export function __resetCjForTests() {
  token = null;
  pendingToken = null;
  last = 0;
}
