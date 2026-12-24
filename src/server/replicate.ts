// BiRefNet (MIT) na Replicate: recorte de fotografias de produto no servidor (~0,0015 $ por foto).
// A chave fica só na Vercel (REPLICATE_API_TOKEN); nunca vai para o navegador.
import { detectPrompt, outfitPrompt, type OutfitGap, type OutfitItem, type OutfitShot } from "./outfit-prompts";
import { imageType, isReadable } from "./image-type";
import { reshootPrompt } from "./photo-prompts";
import { readLimited, safeFetch } from "./safe-fetch";

const API = "https://api.replicate.com/v1";
const MODEL = "sprited/birefnet";
let version: string | null = null;

function token() {
  const t = process.env["REPLICATE_API_TOKEN"];
  if (!t) throw new Error("Falta a chave REPLICATE_API_TOKEN na Vercel (Sensitive, Production) e um novo deploy.");
  return t;
}
const headers = () => ({ Authorization: `Bearer ${token()}`, "Content-Type": "application/json" });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Contas com crédito de teste e sem cartão: 1 pedido/s e no máximo 6 pedidos/min.
export const RETRY_429 = { tries: 4, maxWaitMs: 60_000, budgetMs: 100_000 };

/** Tempo de espera pedido pela Replicate num 429 (Retry-After em segundos ou data, ou "resets in ~30s"). */
export function retryDelay(r: Response, detail: string) {
  const raw = r.headers.get("retry-after") ?? "";
  const asDate = Date.parse(raw);
  const header = /^\d+$/.test(raw.trim()) ? Number(raw) : Number.isFinite(asDate) ? Math.ceil((asDate - Date.now()) / 1000) : 0;
  const fromText = Number(/~?\s*(\d+)\s*s/.exec(detail)?.[1]);
  const secs = header > 0 ? header : fromText > 0 ? fromText : 10;
  // Um pouco de folga aleatória para pedidos simultâneos não voltarem todos ao mesmo tempo.
  return Math.min(RETRY_429.maxWaitMs, secs * 1000 + 1000 + Math.floor(Math.random() * 2000));
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const started = Date.now();
  let r: Response;
  for (let attempt = 1; ; attempt++) {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) });
    if (r.status !== 429) break;
    const wait = retryDelay(r, await r.text().catch(() => ""));
    if (attempt >= RETRY_429.tries || Date.now() - started + wait > RETRY_429.budgetMs)
      throw new Error(
        "A Replicate está a limitar os pedidos (contas sem cartão associado só podem fazer 6 por minuto). Tente daqui a um minuto ou associe um método de pagamento na Replicate.",
      );
    await sleep(wait);
  }
  if (r.status === 401) throw new Error("A Replicate recusou a chave REPLICATE_API_TOKEN.");
  if (r.status === 402) throw new Error("Sem saldo na Replicate: adicione crédito em replicate.com/account/billing.");
  if (!r.ok) {
    // O motivo dado pela Replicate ajuda a perceber o erro (modelo retirado, campo inválido…).
    const body = (await r.text().catch(() => "")) as string;
    let detail = "";
    try {
      const j = JSON.parse(body) as { detail?: unknown; title?: unknown };
      detail = String(j.detail ?? j.title ?? "");
    } catch {
      detail = body;
    }
    detail = detail.replace(/\s+/g, " ").trim().slice(0, 160);
    throw new Error(`A Replicate respondeu ${r.status}${detail ? `: ${detail}` : "."}`);
  }
  return (await r.json()) as T;
}

async function latestVersion() {
  if (version) return version;
  const m = await call<{ latest_version?: { id?: string } }>(`${API}/models/${MODEL}`, { headers: headers() });
  if (!m.latest_version?.id) throw new Error("O modelo BiRefNet deixou de estar disponível na Replicate.");
  return (version = m.latest_version.id);
}

type Prediction = { id: string; status: string; output?: unknown; error?: unknown; urls?: { get?: string } };

/** Cria a previsão, espera pelo fim e devolve o resultado tal como vem. */
async function predictOutput(url: string, body: unknown): Promise<unknown> {
  let p = await call<Prediction>(url, {
    method: "POST",
    headers: { ...headers(), Prefer: "wait=55" },
    body: JSON.stringify(body),
  });
  const started = Date.now();
  while (!["succeeded", "failed", "canceled"].includes(p.status)) {
    if (Date.now() - started > 230_000) throw new Error("A Replicate demorou demasiado. Tente de novo.");
    // 10 s entre consultas: cada uma conta para o limite de 6 pedidos por minuto.
    await sleep(10_000);
    p = await call<Prediction>(p.urls?.get ?? `${API}/predictions/${p.id}`, { headers: headers() });
  }
  if (p.status !== "succeeded") throw new Error(`A Replicate falhou${p.error ? `: ${String(p.error).slice(0, 160)}` : "."}`);
  return p.output;
}

/** Cria a previsão, espera pelo fim e devolve o endereço da imagem produzida. */
async function predict(url: string, body: unknown): Promise<string> {
  const output = await predictOutput(url, body);
  const out = Array.isArray(output) ? output[0] : output;
  const img = typeof out === "string" ? out : (out as { url?: string } | null)?.url;
  if (!img || !/^https:\/\//.test(img)) throw new Error("A Replicate não devolveu imagem.");
  return img;
}

async function download(url: string) {
  // Só se descarrega dos domínios da própria Replicate.
  if (!/(^|\.)replicate\.(delivery|com)$/i.test(new URL(url).hostname))
    throw new Error("A Replicate devolveu um endereço inesperado.");
  const img = await fetch(url, { signal: AbortSignal.timeout(60_000), redirect: "error" });
  if (!img.ok) throw new Error("Não foi possível descarregar a imagem da Replicate.");
  return { bytes: await readLimited(img, 20 * 1024 * 1024, "Imagem da Replicate demasiado grande."), type: (img.headers.get("content-type") ?? "").split(";")[0]!.trim() };
}

// Endereços que a Replicate consegue ler sozinha: o nosso armazenamento (Supabase) e os ficheiros dela.
const READABLE = /(^|\.)(supabase\.co|replicate\.delivery|replicate\.com)$/i;
const INLINE_MAX = 256 * 1024;
const SOURCE_MAX = 8 * 1024 * 1024;

/**
 * Os sites dos fornecedores (ex.: ae01.alicdn.com) recusam a Replicate com 403.
 * Por isso a fotografia é descarregada aqui, no servidor, e entregue à Replicate:
 * inline (data URI) se for pequena, ou enviada para os ficheiros da Replicate.
 */
export async function toReplicateInput(imageUrl: string): Promise<string> {
  if (READABLE.test(new URL(imageUrl).hostname)) return imageUrl;
  const r = await safeFetch(imageUrl, {
    signal: AbortSignal.timeout(20_000),
    headers: {
      // Só JPEG/PNG: o alicdn devolve AVIF ou WebP quando o pedido os aceita, e o modelo não lê AVIF.
      Accept: "image/jpeg,image/png",
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36",
    },
  });
  if (!r.ok) throw new Error(`Não foi possível ler a fotografia do fornecedor (${r.status}).`);
  const bytes = await readLimited(r, SOURCE_MAX, "Fotografia demasiado grande (máx. 8 MB).");
  const type = imageType(r.headers.get("content-type"), bytes);
  if (!type.startsWith("image/")) throw new Error("O endereço do fornecedor não devolveu uma fotografia.");
  if (!isReadable(type)) throw new Error(`O fornecedor enviou a fotografia num formato que a Replicate não lê (${type}).`);
  if (bytes.byteLength <= INLINE_MAX) return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  const form = new FormData();
  const ext = type.split("/")[1] ?? "jpg";
  form.append("content", new Blob([bytes], { type }), `foto.${ext}`);
  const f = await call<{ urls?: { get?: string } }>(`${API}/files`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}` },
    body: form,
  });
  if (!f.urls?.get) throw new Error("A Replicate não aceitou a fotografia.");
  return f.urls.get;
}

/** Corre o BiRefNet sobre uma fotografia pública (https) e devolve os bytes do recorte. */
export async function birefnetCutout(imageUrl: string): Promise<Uint8Array> {
  const v = await latestVersion();
  const image = await toReplicateInput(imageUrl);
  const out = await predict(`${API}/predictions`, {
    version: v,
    input: { image, variant: "general", output_format: "cutout", refine_fg: true },
  });
  return (await download(out)).bytes;
}

/** Modelos oficiais que criam a imagem do produto, do preferido para o de reserva. */
const RESHOOT_MODELS: { model: string; extra: Record<string, unknown> }[] = [
  { model: "google/nano-banana-2", extra: { resolution: "1K" } },
  { model: "google/nano-banana", extra: {} },
];

/**
 * Cria uma imagem só da peça a partir das fotografias do próprio produto (a primeira manda na cor e na
 * vista) e tira-lhe o fundo. Devolve o PNG recortado.
 */
export async function reshootProduct(references: string[], product: string, view: string, color?: string): Promise<Uint8Array> {
  const images = await Promise.all(references.slice(0, 6).map(toReplicateInput));
  const prompt = reshootPrompt(product, view, color);
  let last: unknown;
  for (const { model, extra } of RESHOOT_MODELS) {
    try {
      const out = await predict(`${API}/models/${model}/predictions`, {
        input: { prompt, image_input: images, aspect_ratio: "1:1", output_format: "png", ...extra },
      });
      return await birefnetCutout(out);
    } catch (e) {
      // Só passa ao modelo de reserva se este deixou de existir ou não aceita estes campos.
      if (!isGone(e) && !isRefused(e)) throw e;
      last = e;
    }
  }
  throw last;
}

/** O modelo recusou o formato pedido (422)? Então repete com o formato das imagens de entrada. */
const isUnprocessable = (e: unknown) => e instanceof Error && /respondeu 422/.test(e.message);

/**
 * Cria a fotografia do conjunto com o Gemini 2.5 Flash Image (google/nano-banana, oficial) a partir das
 * fotografias originais dos produtos: flat lay de estilista ou modelo vestido, em 4:5 (feed do Instagram).
 */
export async function generateOutfitPhoto(
  references: string[],
  mode: OutfitShot = "flatlay",
  palette?: string,
  items: OutfitItem[] = [],
  gaps: OutfitGap[] = [],
) {
  const images = await Promise.all(references.slice(0, 8).map(toReplicateInput));
  // A lista de peças só serve se corresponder às imagens enviadas, uma a uma.
  const list = items.length === images.length ? items : [];
  const run = (aspect_ratio: string) =>
    predict(`${API}/models/google/nano-banana/predictions`, {
      input: { prompt: outfitPrompt(mode, palette, list, gaps), image_input: images, aspect_ratio, output_format: "png" },
    });
  const out = await run("4:5").catch((e) => (isUnprocessable(e) ? run("match_input_image") : Promise.reject(e)));
  return download(out);
}

/**
 * Modelos de visão oficiais da Google na Replicate, do preferido para o de reserva. A Replicate retira
 * modelos antigos sem aviso (404/410): se nenhum destes existir, procura o Gemini Flash mais recente.
 */
export const DETECT_MODELS = ["google/gemini-3.5-flash", "google/gemini-3-flash", "google/gemini-2.5-flash"];
let detectModel: string | null = null;
const isGone = (e: unknown) => e instanceof Error && /respondeu (404|410)\b/.test(e.message);
// Modelo que existe mas não aceita estes campos: passa ao seguinte.
const isRefused = (e: unknown) => e instanceof Error && /respondeu (400|422)\b/.test(e.message);

/** Versão do nome (gemini-3.5-flash → 3.5); "lite" e variantes de imagem ficam para o fim ou de fora. */
export function geminiRank(name: string) {
  const m = /^google\/gemini-(\d+(?:\.\d+)?)-flash(-lite)?$/.exec(name);
  if (!m) return -1;
  return Number(m[1]) - (m[2] ? 100 : 0);
}

/** Pesquisa na Replicate os modelos Gemini Flash da Google, do mais recente para o mais antigo. */
async function searchGeminiModels(): Promise<string[]> {
  try {
    const r = await call<{ models?: unknown[]; results?: unknown[] }>(`${API}/search?query=${encodeURIComponent("google gemini flash")}&limit=50`, {
      headers: headers(),
    });
    const names = (r.models ?? r.results ?? [])
      .map((x) => {
        const m = ((x as { model?: unknown }).model ?? x) as { owner?: unknown; name?: unknown };
        return `${String(m.owner ?? "")}/${String(m.name ?? "")}`;
      })
      .filter((n) => geminiRank(n) !== -1);
    return [...new Set(names)].sort((a, b) => geminiRank(b) - geminiRank(a));
  } catch {
    return [];
  }
}

/**
 * Encontra cada peça do conjunto na fotografia gerada (Gemini Flash, oficial na Replicate), verifica se
 * cada uma é fiel ao produto e aponta o que lá aparece sem estar no conjunto. Devolve o texto (JSON),
 * lido por parseDetection.
 */
export async function detectOutfitPieces(photo: string, references: string[], items: OutfitItem[], catalog: OutfitItem[] = []) {
  const refs = references.slice(0, 8);
  return askVision(detectPrompt(items.slice(0, refs.length), catalog.slice(0, 60)), [photo, ...refs]);
}

/** Pergunta a um modelo de visão sobre as imagens dadas e devolve o texto (JSON) da resposta. */
export async function askVision(prompt: string, photos: string[]): Promise<string> {
  // 1.º: Vercel AI Gateway (catálogo estável de modelos, autenticado pelo próprio projeto na Vercel).
  let gatewayFail = "";
  const { gatewayToken, gatewayVision, GATEWAY_VISION_MODELS, modelOnlyRefusal } = await import("./ai-gateway");
  const gt = await gatewayToken();
  if (gt) {
    for (const model of GATEWAY_VISION_MODELS) {
      try {
        return await gatewayVision(model, prompt, photos, gt);
      } catch (e) {
        gatewayFail = e instanceof Error ? e.message : String(e);
        // Sem acesso ou sem crédito: os outros modelos do Gateway também falham.
        const status = (e as { status?: number }).status ?? 0;
        if ((status === 401 || status === 402 || status === 403) && !modelOnlyRefusal(gatewayFail)) break;
      }
    }
  } else gatewayFail = "sem token do AI Gateway (AI_GATEWAY_API_KEY ou OIDC da Vercel)";
  // 2.º: Replicate.
  const images = await Promise.all(photos.map(toReplicateInput));
  const input = { prompt, images, temperature: 0 };
  const tried = new Set<string>();
  let last: unknown = null;
  let out: unknown;
  let searched = false;
  let queue = [...new Set([...(detectModel ? [detectModel] : []), ...DETECT_MODELS])];
  while (out === undefined) {
    const model = queue.shift();
    if (!model) {
      if (searched) break;
      searched = true;
      queue = (await searchGeminiModels()).filter((m) => !tried.has(m));
      continue;
    }
    tried.add(model);
    try {
      out = await predictOutput(`${API}/models/${model}/predictions`, { input });
      detectModel = model;
    } catch (e) {
      if (!isGone(e) && !isRefused(e)) throw e;
      last = e;
      if (detectModel === model) detectModel = null;
    }
  }
  if (out === undefined) {
    const why = last instanceof Error ? ` (${last.message})` : "";
    throw new Error(
      `Nenhum modelo de visão respondeu. AI Gateway da Vercel: ${gatewayFail}. Replicate${why}: tentados ${[...tried].join(", ")}.`,
    );
  }
  // Os modelos de texto da Replicate devolvem o texto aos bocados (lista de strings).
  const text = Array.isArray(out) ? out.map(String).join("") : typeof out === "string" ? out : "";
  if (!text.trim()) throw new Error("O modelo de visão não devolveu resposta.");
  return text;
}
