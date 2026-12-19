// Cálculos do tráfego (sessões, canais, funil, percursos) a partir dos registos da loja. Funções puras.
import { CHANNEL_ORDER, type ChannelKey } from "@/lib/attribution";

export type Hit = {
  session_id: string | null;
  event: string | null;
  path: string;
  product_id: string | null;
  channel: string | null;
  source: string | null;
  campaign: string | null;
  device: string | null;
  country?: string | null;
  value: number | string | null;
  created_at: string;
};

export type Session = {
  id: string;
  channel: ChannelKey;
  source: string;
  campaign: string | null;
  device: string;
  /** Código ISO do país (ex.: PT) ou null quando não se sabe. */
  country: string | null;
  start: string;
  pages: string[];
  products: string[];
  cartProducts: string[];
  viewedProduct: boolean;
  cart: boolean;
  checkout: boolean;
  order: boolean;
  revenue: number;
};

const asChannel = (c: string | null): ChannelKey => (CHANNEL_ORDER.includes(c as ChannelKey) ? (c as ChannelKey) : "direto");

export function toSessions(hits: Hit[]): Session[] {
  const groups = new Map<string, Hit[]>();
  hits.forEach((h, i) => {
    const k = h.session_id ?? `solo-${i}`;
    const g = groups.get(k);
    if (g) g.push(h);
    else groups.set(k, [h]);
  });
  const out: Session[] = [];
  for (const [id, list] of groups) {
    list.sort((a, b) => a.created_at.localeCompare(b.created_at));
    const first = list[0]!;
    const views = list.filter((h) => (h.event ?? "view") === "view");
    const pages: string[] = [];
    for (const v of views) if (pages.at(-1) !== v.path) pages.push(v.path);
    const orders = list.filter((h) => h.event === "order");
    out.push({
      id,
      channel: asChannel(first.channel),
      source: first.source ?? "(direto)",
      campaign: first.campaign ?? null,
      device: first.device ?? "desconhecido",
      country: list.find((h) => h.country)?.country ?? null,
      start: first.created_at,
      pages,
      products: [...new Set(views.map((v) => v.product_id).filter((x): x is string => !!x))],
      cartProducts: [...new Set(list.filter((h) => h.event === "cart").map((h) => h.product_id).filter((x): x is string => !!x))],
      viewedProduct: views.some((v) => !!v.product_id),
      cart: list.some((h) => h.event === "cart"),
      checkout: list.some((h) => h.event === "checkout"),
      order: orders.length > 0,
      revenue: orders.reduce((t, h) => t + (Number(h.value) || 0), 0),
    });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

export type Summary = {
  sessions: number;
  pageviews: number;
  pagesPerSession: number;
  bounceRate: number;
  productRate: number;
  cartRate: number;
  checkoutRate: number;
  conversionRate: number;
  orders: number;
  revenue: number;
};

const rate = (n: number, d: number) => (d ? n / d : 0);

export function summarize(s: Session[]): Summary {
  const pageviews = s.reduce((t, x) => t + x.pages.length, 0);
  const orders = s.filter((x) => x.order).length;
  return {
    sessions: s.length,
    pageviews,
    pagesPerSession: rate(pageviews, s.length),
    bounceRate: rate(s.filter((x) => x.pages.length <= 1 && !x.cart).length, s.length),
    productRate: rate(s.filter((x) => x.viewedProduct).length, s.length),
    cartRate: rate(s.filter((x) => x.cart).length, s.length),
    checkoutRate: rate(s.filter((x) => x.checkout).length, s.length),
    conversionRate: rate(orders, s.length),
    orders,
    revenue: s.reduce((t, x) => t + x.revenue, 0),
  };
}

export function byChannel(s: Session[]) {
  return CHANNEL_ORDER.map((c) => ({ channel: c, ...summarize(s.filter((x) => x.channel === c)) })).filter((r) => r.sessions > 0);
}

/** Sessões por dia e por canal (para o gráfico empilhado). */
export function daily(s: Session[], days: number, now = Date.now()) {
  const keys = Array.from({ length: days }, (_, i) => new Date(now - (days - 1 - i) * 864e5).toISOString().slice(0, 10));
  return keys.map((d) => {
    const counts: Partial<Record<ChannelKey, number>> = {};
    for (const x of s) if (x.start.startsWith(d)) counts[x.channel] = (counts[x.channel] ?? 0) + 1;
    return { date: d, counts, total: Object.values(counts).reduce((a, b) => a + (b ?? 0), 0) };
  });
}

/** Funil: visitas → viram produto → carrinho → checkout → encomenda. */
export function funnel(s: Session[]) {
  return [
    { step: "Visitas", n: s.length },
    { step: "Viram um produto", n: s.filter((x) => x.viewedProduct).length },
    { step: "Adicionaram ao carrinho", n: s.filter((x) => x.cart).length },
    { step: "Chegaram ao checkout", n: s.filter((x) => x.checkout).length },
    { step: "Encomendaram", n: s.filter((x) => x.order).length },
  ];
}

const top = <T extends string>(items: T[], n = 10) =>
  Object.entries(items.reduce<Record<string, number>>((a, k) => ((a[k] = (a[k] ?? 0) + 1), a), {}))
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);

export const landingPages = (s: Session[]) => top(s.map((x) => x.pages[0]).filter((x): x is string => !!x));
export const exitPages = (s: Session[]) => top(s.map((x) => x.pages.at(-1)).filter((x): x is string => !!x));
export const allPages = (s: Session[]) => top(s.flatMap((x) => x.pages));
export const devices = (s: Session[]) => top(s.map((x) => x.device), 5);
/** Países das visitas (código ISO; "??" quando não se sabe). */
export const countries = (s: Session[], n = 10) => top(s.map((x) => x.country ?? "??"), n);
/** Percursos mais comuns (primeiras 3 páginas da visita). */
export const paths = (s: Session[]) => top(s.filter((x) => x.pages.length > 1).map((x) => x.pages.slice(0, 3).join(" → ")), 8);

export function campaigns(s: Session[]) {
  const map = new Map<string, Session[]>();
  for (const x of s) if (x.campaign) {
    const k = `${x.channel}|${x.source}|${x.campaign}`;
    map.set(k, [...(map.get(k) ?? []), x]);
  }
  return [...map.entries()]
    .map(([k, list]) => {
      const [channel, source, campaign] = k.split("|") as [ChannelKey, string, string];
      return { channel, source, campaign, ...summarize(list) };
    })
    .sort((a, b) => b.sessions - a.sessions);
}

/** Produtos que mais rendem num conjunto de sessões: encomendas, carrinhos e visualizações. */
export function topProducts(s: Session[], n = 5) {
  const m = new Map<string, { views: number; carts: number; orders: number }>();
  const get = (id: string) => m.get(id) ?? (m.set(id, { views: 0, carts: 0, orders: 0 }), m.get(id)!);
  for (const x of s) {
    x.products.forEach((p) => get(p).views++);
    x.cartProducts.forEach((p) => {
      get(p).carts++;
      if (x.order) get(p).orders++;
    });
  }
  return [...m.entries()]
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => b.orders - a.orders || b.carts - a.carts || b.views - a.views)
    .slice(0, n);
}

/** Plataformas de anúncios: tráfego pago e orgânico de cada uma. */
export const PLATFORMS = [
  { key: "Google", paid: "pago-google", organic: (x: Session) => x.channel === "pesquisa" && /google/.test(x.source) },
  { key: "Meta", paid: "pago-meta", organic: (x: Session) => x.channel === "social" && /facebook|instagram|fb\./.test(x.source) },
  { key: "TikTok", paid: "pago-tiktok", organic: (x: Session) => x.channel === "social" && /tiktok/.test(x.source) },
  { key: "Pinterest", paid: "pago-pinterest", organic: (x: Session) => x.channel === "social" && /pinterest|pin\.it/.test(x.source) },
  { key: "Email", paid: "email", organic: () => false },
] as const;

export function platformStats(s: Session[], key: (typeof PLATFORMS)[number]["key"], since7: string) {
  const p = PLATFORMS.find((x) => x.key === key)!;
  const paid = s.filter((x) => x.channel === p.paid);
  const organic = s.filter(p.organic);
  const all = [...paid, ...organic];
  const live = [...new Set(paid.filter((x) => x.start >= since7 && x.campaign).map((x) => x.campaign!))];
  return { paid: summarize(paid), organic: summarize(organic), all: summarize(all), liveCampaigns: live, top: topProducts(all, 3) };
}
