// De onde veio cada visita (canal), a partir do endereço de entrada (UTM, gclid…) e do referenciador.
// Funções puras: correm no navegador ao entrar e nos testes.

export type ChannelKey =
  | "pago-google"
  | "pago-meta"
  | "pago-tiktok"
  | "pago-pinterest"
  | "pago-outro"
  | "pesquisa"
  | "social"
  | "email"
  | "referencia"
  | "direto"
  | "interno";

export const CHANNEL_INFO: Record<ChannelKey, { label: string; color: string; paid: boolean }> = {
  "pago-google": { label: "Google Ads", color: "#3b6fd8", paid: true },
  "pago-meta": { label: "Meta Ads", color: "#7a5ad6", paid: true },
  "pago-tiktok": { label: "TikTok Ads", color: "#d0476d", paid: true },
  "pago-pinterest": { label: "Pinterest Ads", color: "#c2302e", paid: true },
  "pago-outro": { label: "Outros anúncios", color: "#a15c9e", paid: true },
  pesquisa: { label: "Pesquisa orgânica", color: "#2f8a68", paid: false },
  social: { label: "Redes sociais", color: "#d08a2c", paid: false },
  email: { label: "Email", color: "#3aa6b9", paid: false },
  referencia: { label: "Outros sites", color: "#8c7a5b", paid: false },
  direto: { label: "Direto", color: "#e0b43a", paid: false },
  interno: { label: "Novo separador da loja", color: "#a8b5a0", paid: false },
};

export const CHANNEL_ORDER = Object.keys(CHANNEL_INFO) as ChannelKey[];

export type Attribution = { channel: ChannelKey; source: string; medium: string | null; campaign: string | null };

const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|yandex|baidu|qwant|startpage)\.|search\.brave\.com/i;
const SOCIAL_DOMAINS = [
  "facebook.com", "fb.com", "instagram.com", "tiktok.com", "pinterest.com", "pin.it", "linkedin.com", "lnkd.in",
  "reddit.com", "youtube.com", "youtu.be", "whatsapp.com", "wa.me", "threads.net", "snapchat.com", "t.co", "x.com", "twitter.com",
];
const isSocial = (h: string) =>
  SOCIAL_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`)) || /(^|\.)pinterest\.[a-z.]+$/.test(h);
const MAIL = /(^|\.)(mail\.google|outlook\.live|mail\.yahoo|webmail)\./i;
const PAID_MEDIUM = /^(cpc|ppc|paid|paid[_-]?social|paidsocial|cpm|cpv|display|ads?|retargeting|shopping)$/i;

const clean = (v: string | null | undefined, max: number) => {
  const s = (v ?? "").trim().toLowerCase().slice(0, max);
  return s || null;
};

function paidBySource(source: string): ChannelKey {
  if (/google|youtube|gads|adwords/.test(source)) return "pago-google";
  if (/meta|facebook|fb|instagram|ig/.test(source)) return "pago-meta";
  if (/tiktok/.test(source)) return "pago-tiktok";
  if (/pinterest/.test(source)) return "pago-pinterest";
  return "pago-outro";
}

/** Classifica a entrada na loja. `host` é o domínio da própria loja. */
export function attribute(input: { url: string; referrer: string | null; host: string }): Attribution {
  let params: URLSearchParams;
  try {
    params = new URL(input.url).searchParams;
  } catch {
    params = new URLSearchParams();
  }
  let refHost = "";
  try {
    refHost = input.referrer ? new URL(input.referrer).hostname.replace(/^www\./, "") : "";
  } catch {
    refHost = "";
  }
  const utmSource = clean(params.get("utm_source"), 80);
  const medium = clean(params.get("utm_medium"), 60);
  const campaign = clean(params.get("utm_campaign"), 120);
  const source = utmSource ?? (refHost || "(direto)");

  let channel: ChannelKey;
  if (params.get("gclid") || params.get("gbraid") || params.get("wbraid")) channel = "pago-google";
  else if (params.get("ttclid")) channel = "pago-tiktok";
  else if (medium && PAID_MEDIUM.test(medium)) channel = paidBySource(source);
  else if (medium && /e-?mail|newsletter/.test(medium)) channel = "email";
  else if (utmSource && /mailchimp|klaviyo|brevo|sendinblue|newsletter/.test(utmSource)) channel = "email";
  else if (medium && /social|organic[_-]?social/.test(medium)) channel = "social";
  else if (refHost && (refHost === input.host.replace(/^www\./, "") || refHost.endsWith(`.${input.host}`))) channel = "interno";
  else if (refHost && MAIL.test(`${refHost}.`)) channel = "email";
  else if (refHost && SEARCH.test(`${refHost}.`)) channel = "pesquisa";
  else if (refHost && isSocial(refHost)) channel = "social";
  else if (params.get("fbclid")) channel = "social"; // o Facebook junta fbclid também a links orgânicos
  else if (refHost) channel = "referencia";
  else channel = "direto";

  return { channel, source, medium, campaign };
}

export function deviceOf(width: number): "mobile" | "tablet" | "desktop" {
  return width < 768 ? "mobile" : width < 1100 ? "tablet" : "desktop";
}

/** Cores das etapas do funil e das barras das listas (sem preto). */
export const FUNNEL_COLORS = ["#3b6fd8", "#3aa6b9", "#2f8a68", "#d08a2c", "#c2502e"] as const;
export const BAR_COLOR = "#5a8fa3";
