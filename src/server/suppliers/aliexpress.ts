// AliExpress — Open Platform (openservice.aliexpress.com), app da categoria Drop Shipping.
// Gateway api-sg.aliexpress.com. Assinatura HMAC-SHA256 (sign_method=sha256) sobre os
// parâmetros ordenados (chave+valor); nas interfaces de sistema (/auth/...) o caminho da API
// vem antes dos parâmetros. Produtos: aliexpress.ds.product.get com o token do dono da loja.
import { createHmac } from "node:crypto";
import {
  SupplierError,
  cheapestShipping,
  httpsOnly,
  toNumber,
  variantImage,
  type SupplierShipping,
  type StockResult,
  type SupplierAdapter,
  type SupplierProduct,
  type SupplierVariant,
} from "./types";

const GATEWAY = "https://api-sg.aliexpress.com";
const env = (k: string) => process.env[k]?.trim() || "";
const appKey = () => env("ALIEXPRESS_APP_KEY");
const appSecret = () => env("ALIEXPRESS_APP_SECRET");

export const ALIEXPRESS_CALLBACK_PATH = "/api/aliexpress/callback";

/** Tem de ser igual ao Callback URL registado na app (ALIEXPRESS_CALLBACK_URL sobrepõe-se). */
export function aliexpressRedirectUri(origin: string) {
  return env("ALIEXPRESS_CALLBACK_URL") || `${origin}${ALIEXPRESS_CALLBACK_PATH}`;
}

/** Assinatura oficial: HMAC-SHA256(segredo, [caminho] + k1v1k2v2…) em hexadecimal maiúsculo. */
export function signAliExpress(secret: string, params: Record<string, string>, apiPath?: string) {
  const base =
    (apiPath ?? "") +
    Object.keys(params)
      .filter((k) => k !== "sign" && params[k] !== undefined && params[k] !== "")
      .sort()
      .map((k) => `${k}${params[k]}`)
      .join("");
  return createHmac("sha256", secret).update(base, "utf8").digest("hex").toUpperCase();
}

async function post(url: string, params: Record<string, string>) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
      body: new URLSearchParams(params).toString(),
      signal: ctrl.signal,
      redirect: "error",
    });
    const text = await res.text();
    if (!res.ok) throw new SupplierError(`A AliExpress respondeu ${res.status}`, "aliexpress", res.status);
    return JSON.parse(text) as Record<string, unknown>;
  } catch (e) {
    if (e instanceof SupplierError) throw e;
    if ((e as Error).name === "AbortError")
      throw new SupplierError("A AliExpress demorou demasiado a responder", "aliexpress");
    throw new SupplierError("Não foi possível contactar a AliExpress", "aliexpress");
  } finally {
    clearTimeout(t);
  }
}

const common = () => ({ app_key: appKey(), timestamp: String(Date.now()), sign_method: "sha256" });

// ---------- OAuth (interfaces de sistema) ----------

export function authorizeUrl(redirectUri: string, state: string) {
  const u = new URL(`${GATEWAY}/oauth/authorize`);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("force_auth", "true");
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("client_id", appKey());
  u.searchParams.set("state", state);
  return u.toString();
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expire_time?: number | string; // ms
  refresh_token_valid_time?: number | string; // ms
  account?: string;
  code?: string;
  message?: string;
};

async function systemCall(apiPath: string, extra: Record<string, string>): Promise<TokenResponse> {
  const params: Record<string, string> = { ...common(), ...extra };
  params["sign"] = signAliExpress(appSecret(), params, apiPath);
  const r = (await post(`${GATEWAY}/rest${apiPath}`, params)) as TokenResponse;
  if (!r.access_token) {
    throw new SupplierError(`AliExpress recusou a autorização: ${r.message ?? r.code ?? "sem token"}`, "aliexpress");
  }
  return r;
}

const ms = (v: unknown) => {
  const n = toNumber(v);
  return n ? new Date(n).toISOString() : null;
};

function toCredential(r: TokenResponse) {
  return {
    accessToken: r.access_token!,
    refreshToken: r.refresh_token ?? null,
    expiresAt: ms(r.expire_time),
    refreshExpiresAt: ms(r.refresh_token_valid_time),
    account: r.account ?? null,
  };
}

export async function exchangeCode(code: string) {
  const cred = toCredential(await systemCall("/auth/token/create", { code }));
  cached = null;
  return cred;
}

async function refresh(refreshToken: string) {
  return toCredential(await systemCall("/auth/token/refresh", { refresh_token: refreshToken }));
}

// Token em memória por instância; a fonte de verdade é a tabela cifrada.
let cached: { token: string; expires: number } | null = null;

async function accessToken(): Promise<string> {
  if (cached && cached.expires > Date.now() + 3600_000) return cached.token;
  const { loadCredential, saveCredential } = await import("../supplier-credentials");
  let cred = await loadCredential("aliexpress", appSecret());
  if (!cred) throw new SupplierError("Falta ligar a conta AliExpress no painel (botão «Ligar AliExpress»).", "aliexpress");
  const exp = cred.expiresAt ? Date.parse(cred.expiresAt) : Infinity;
  if (exp < Date.now() + 24 * 3600_000 && cred.refreshToken) {
    cred = await refresh(cred.refreshToken);
    await saveCredential("aliexpress", appSecret(), cred);
  } else if (exp < Date.now()) {
    throw new SupplierError("A autorização da AliExpress expirou. Volte a ligar a conta no painel.", "aliexpress");
  }
  cached = { token: cred.accessToken, expires: cred.expiresAt ? Date.parse(cred.expiresAt) : Date.now() + 86400_000 };
  return cached.token;
}

// ---------- Interfaces de negócio ----------

// Limite de pedidos da AliExpress ("Api access frequency exceeds the limit"): os pedidos de negócio
// vão em fila, espaçados, e um pedido recusado por excesso é repetido com espera crescente.
// "DELIVERY_RATE_LIMIT_FOR_SINGLE_PRODUCT" (código 508): limite por produto na consulta de portes;
// passa ao fim de alguns segundos, por isso as esperas começam em 4 s.
const pacing = { gapMs: 1100, retryMs: [4000, 8000, 15_000] };
let aeQueue: Promise<unknown> = Promise.resolve();
let aeLast = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const isRateLimit = (msg: string) =>
  /frequen|exceeds?\s*the\s*limit|limit\s*exceeded|too\s*many|ApiCallLimit|RATE_LIMIT|respondeu 429/i.test(msg);

function paced<T>(fn: () => Promise<T>): Promise<T> {
  const run = aeQueue.then(async () => {
    const wait = aeLast + pacing.gapMs - Date.now();
    if (wait > 0) await sleep(wait);
    try {
      return await fn();
    } finally {
      aeLast = Date.now();
    }
  });
  aeQueue = run.catch(() => undefined);
  return run;
}

async function businessCall(
  method: string,
  extra: Record<string, string>,
  check?: (result: unknown) => void,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await paced(() => businessCallOnce(method, extra));
      check?.(result);
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const backoff = pacing.retryMs[attempt];
      if (!isRateLimit(msg) || backoff === undefined) throw e;
      await sleep(backoff);
    }
  }
}

async function businessCallOnce(method: string, extra: Record<string, string>) {
  const params: Record<string, string> = { ...common(), method, access_token: await accessToken(), ...extra };
  params["sign"] = signAliExpress(appSecret(), params);
  const r = await post(`${GATEWAY}/sync`, params);
  const errorResponse = r["error_response"] as { msg?: string; sub_msg?: string; code?: string } | undefined;
  if (errorResponse) {
    if (/token/i.test(`${errorResponse.code} ${errorResponse.msg}`)) cached = null;
    throw new SupplierError(`AliExpress: ${errorResponse.sub_msg ?? errorResponse.msg ?? errorResponse.code}`, "aliexpress");
  }
  const key = `${method.replace(/\./g, "_")}_response`;
  const body = (r[key] ?? r) as { result?: unknown; rsp_code?: number | string; rsp_msg?: string };
  if (body.rsp_code !== undefined && String(body.rsp_code) !== "200")
    throw new SupplierError(`AliExpress: ${body.rsp_msg ?? body.rsp_code}`, "aliexpress");
  return body.result;
}

// As listas da AliExpress podem vir embrulhadas: { ae_item_sku_info_d_t_o: [...] }.
function list<T>(v: unknown): T[] {
  if (Array.isArray(v)) return v as T[];
  if (v && typeof v === "object") {
    const inner = Object.values(v as Record<string, unknown>).find(Array.isArray);
    if (inner) return inner as T[];
  }
  return [];
}

type AeSkuProp = {
  sku_property_name?: string;
  sku_property_value?: string;
  property_value_definition_name?: string;
  sku_image?: string;
};
type AeSku = {
  id?: string | number;
  sku_id?: string | number;
  sku_attr?: string;
  sku_price?: string | number;
  offer_sale_price?: string | number;
  sku_available_stock?: number | string;
  ipm_sku_stock?: number | string;
  currency_code?: string;
  ae_sku_property_dtos?: unknown;
};
type AeProp = { attr_name?: string; attr_value?: string };
type AeResult = {
  ae_item_properties?: unknown;
  ae_item_base_info_dto?: { subject?: string; detail?: string; product_id?: number | string; currency_code?: string; product_status_type?: string };
  ae_multimedia_info_dto?: { image_urls?: string };
  ae_item_sku_info_dtos?: unknown;
};

const SIZE_NAME = /size|tamanho|talla|taille|größe/i;
const COLOR_NAME = /colou?r|cor\b|farbe|couleur/i;

export function mapAliExpressProduct(productId: string, r: AeResult): SupplierProduct {
  const base = r.ae_item_base_info_dto ?? {};
  const images = httpsOnly((r.ae_multimedia_info_dto?.image_urls ?? "").split(/[;,]/).map((s) => s.trim()));
  const online = !base.product_status_type || base.product_status_type === "onSelling";
  const variants: SupplierVariant[] = list<AeSku>(r.ae_item_sku_info_dtos).map((s, i) => {
    const props = list<AeSkuProp>(s.ae_sku_property_dtos);
    const val = (p: AeSkuProp) => (p.property_value_definition_name || p.sku_property_value || "").trim() || null;
    const size = props.find((p) => SIZE_NAME.test(p.sku_property_name ?? ""));
    const color = props.find((p) => COLOR_NAME.test(p.sku_property_name ?? "")) ?? props.find((p) => p !== size);
    const stock = toNumber(s.sku_available_stock ?? s.ipm_sku_stock);
    return {
      id: String(s.sku_id ?? s.id ?? s.sku_attr ?? i),
      sku: s.sku_attr ?? null,
      size: size ? val(size) : null,
      color: color ? val(color) : null,
      cost: toNumber(s.offer_sale_price ?? s.sku_price),
      suggestedPrice: null,
      stock,
      available: online && (stock === null || stock > 0),
      // A fotografia vem na propriedade da cor; algumas fichas põem-na noutra propriedade.
      ...variantImage(color?.sku_image || props.find((p) => p.sku_image)?.sku_image),
    };
  });
  return {
    provider: "aliexpress",
    externalId: productId,
    url: `https://www.aliexpress.com/item/${productId}.html`,
    title: (base.subject ?? "").trim(),
    description: base.detail ?? "",
    images,
    categoryHint: base.subject ?? "",
    currency: list<AeSku>(r.ae_item_sku_info_dtos)[0]?.currency_code ?? base.currency_code ?? "EUR",
    variants,
    specs: list<AeProp>(r.ae_item_properties)
      .map((x) => ({ name: (x.attr_name ?? "").trim(), value: (x.attr_value ?? "").trim() }))
      .filter((x) => x.name && x.value && x.name.length <= 60 && x.value.length <= 120)
      .slice(0, 30),
  };
}

async function getProduct(id: string) {
  const result = (await businessCall("aliexpress.ds.product.get", {
    product_id: id,
    ship_to_country: "PT",
    target_currency: "EUR",
    target_language: "pt",
  })) as AeResult | undefined;
  if (!result?.ae_item_base_info_dto) throw new SupplierError("Produto não encontrado na AliExpress", "aliexpress", 404);
  return mapAliExpressProduct(id, result);
}

type AeDelivery = {
  code?: string;
  company?: string;
  free_shipping?: boolean | string;
  shipping_fee_cent?: string | number;
  shipping_fee_format?: string;
  shipping_fee_currency?: string;
  min_delivery_days?: number | string;
  max_delivery_days?: number | string;
};

/** "€ 1,99", "US $1.99", "1.234,50 €" → 1.99 / 1234.5. */
export function parseMoneyText(v: unknown): number | null {
  const m = String(v ?? "").match(/\d[\d.,\s]*/);
  if (!m) return null;
  let t = m[0].replace(/\s/g, "").replace(/[.,]$/, "");
  const lastSep = Math.max(t.lastIndexOf(","), t.lastIndexOf("."));
  if (lastSep >= 0 && t.length - lastSep - 1 <= 2) {
    // último separador com 1-2 casas = decimal
    t = t.slice(0, lastSep).replace(/[.,]/g, "") + "." + t.slice(lastSep + 1);
  } else t = t.replace(/[.,]/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * Valor dos portes de uma opção de aliexpress.ds.freight.query. A documentação diz que
 * shipping_fee_cent está em cêntimos, mas o exemplo oficial traz "1.99" com "$1.99".
 * Por isso: o texto formatado manda; sem ele, um valor com casas decimais está em unidades
 * e um inteiro em cêntimos.
 */
export function aeShippingFee(o: AeDelivery): number | null {
  const free = String(o.free_shipping ?? "").toLowerCase() === "true";
  if (free) return 0;
  const fromText = parseMoneyText(o.shipping_fee_format);
  if (fromText !== null) return fromText;
  const raw = String(o.shipping_fee_cent ?? "").trim();
  const n = toNumber(raw);
  if (n === null) return null;
  return /[.,]/.test(raw) ? n : n / 100;
}

const NO_DELIVERY =
  /no\s*(delivery|shipping|logistic)|not\s*(deliver|ship)|DELIVERY_NOT_AVAILABLE|unsaleable|cannot\s*be\s*shipped/i;

export function mapAliExpressFreight(result: unknown): SupplierShipping | null {
  const r = (result ?? {}) as { delivery_options?: unknown; success?: boolean | string };
  return cheapestShipping(
    list<AeDelivery>(r.delivery_options).flatMap((o) => {
      const cost = aeShippingFee(o);
      if (cost === null) return [];
      return [
        {
          cost,
          currency: o.shipping_fee_currency?.trim() || "EUR",
          method: (o.company ?? o.code ?? "").trim() || null,
          daysMin: toNumber(o.min_delivery_days),
          daysMax: toNumber(o.max_delivery_days),
        },
      ];
    }),
  );
}

// "All SKU Unsaleable": nenhuma variante se vende para Portugal (produto retirado ou sem envio).
export const isGone = (e: unknown, msg: string) =>
  (e instanceof SupplierError && e.status === 404) || /unsaleable|not[\s_]*found|não encontrado|offline|off.?shelf|delisted|not[\s_]*exist/i.test(msg);
export const isAccountError = (msg: string) => /token|sign|app.?key|auth|permission|credencia|autoriza/i.test(msg);

export const aliexpressAdapter: SupplierAdapter = {
  key: "aliexpress",
  name: "AliExpress",
  env: ["ALIEXPRESS_APP_KEY", "ALIEXPRESS_APP_SECRET", "SUPABASE_SERVICE_ROLE_KEY"],
  configured: () => !!appKey() && !!appSecret() && !!env("SUPABASE_SERVICE_ROLE_KEY"),
  parseRef(input) {
    const s = input.trim();
    try {
      const u = new URL(s);
      if (!/(^|\.)aliexpress\.(com|us|ru)$/i.test(u.hostname)) return null;
      return u.pathname.match(/\/item\/(?:[^/]*?\D)?(\d{9,20})\.html/)?.[1] ?? null;
    } catch {
      return /^\d{9,20}$/.test(s) ? s : null;
    }
  },
  fetchProduct: getProduct,
  async fetchShipping(id, skuId, country = "PT") {
    const result = await businessCall(
      "aliexpress.ds.freight.query",
      {
        queryDeliveryReq: JSON.stringify({
          quantity: 1,
          shipToCountry: country,
          productId: id,
          ...(skuId && /^\d+$/.test(skuId) ? { selectedSkuId: skuId } : {}),
          language: "pt_PT",
          currency: "EUR",
          locale: "pt_PT",
        }),
      },
      // Resposta "sem sucesso" (ex.: limite de pedidos) não é "sem envio para Portugal":
      // falha (e repete se for limite) em vez de ficar gravada como sem portes.
      (res) => {
        const r = (res ?? {}) as { success?: boolean | string; msg?: string; code?: string | number };
        if (String(r.success).toLowerCase() !== "false" || mapAliExpressFreight(res)) return;
        const msg = String(r.msg ?? r.code ?? "consulta de portes recusada");
        if (!NO_DELIVERY.test(msg)) throw new SupplierError(`AliExpress: ${msg}`, "aliexpress");
      },
    );
    return mapAliExpressFreight(result);
  },
  async fetchStock(ids) {
    const out: StockResult[] = [];
    for (const id of ids) {
      try {
        const p = await getProduct(id);
        out.push({ externalId: id, variants: p.variants.map((v) => ({ id: v.id, sku: v.sku, stock: v.stock, available: v.available, ...variantImage(v.image) })) });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        // Credenciais ou ligação: afeta todos os produtos, pára e avisa.
        if (isAccountError(msg)) throw e;
        out.push(isGone(e, msg) ? { externalId: id, variants: [], gone: true } : { externalId: id, variants: [], error: msg });
      }
    }
    return out;
  },
  async ping() {
    await accessToken();
  },
};

/** Só para testes. */
export function __resetAliExpressForTests(p?: Partial<typeof pacing>) {
  cached = null;
  aeLast = 0;
  Object.assign(pacing, { gapMs: 1100, retryMs: [4000, 8000, 15_000] }, p);
}
