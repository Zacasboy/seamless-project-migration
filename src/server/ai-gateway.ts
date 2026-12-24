// Vercel AI Gateway: modelos de visão (Gemini) sem chave nova. Na Vercel, a função recebe um token
// OIDC do próprio projeto; fora dela (ou para forçar) usa AI_GATEWAY_API_KEY. Só corre no servidor.
import { imageType, isReadable } from "./image-type";
import { readLimited, safeFetch } from "./safe-fetch";

const URL_CHAT = "https://ai-gateway.vercel.sh/v1/chat/completions";

/** Modelos de visão da Google no AI Gateway, do preferido para o de reserva. */
export const GATEWAY_VISION_MODELS = [
  "google/gemini-3-flash",
  "google/gemini-3.5-flash",
  "google/gemini-2.5-flash",
  // Disponíveis no plano grátis do AI Gateway (sem crédito comprado).
  "google/gemini-2.5-flash-lite",
  "google/gemini-3.1-flash-lite",
];

/** 403 só deste modelo (ex.: «Free tier users do not have access to this model»): vale a pena tentar o seguinte. */
export const modelOnlyRefusal = (message: string) => /access to this model|not available on (the )?free|model.*not (allowed|available)/i.test(message);

export async function gatewayToken(): Promise<string | null> {
  const key = process.env["AI_GATEWAY_API_KEY"]?.trim();
  if (key) return key;
  try {
    const { getVercelOidcTokenSync } = await import("@vercel/oidc");
    return getVercelOidcTokenSync();
  } catch {
    return process.env["VERCEL_OIDC_TOKEN"]?.trim() || null;
  }
}

// O nosso armazenamento é público: o modelo lê-o pelo endereço. As fotos dos fornecedores vão em data URI.
const PUBLIC = /(^|\.)supabase\.co$/i;
async function imagePart(url: string) {
  if (PUBLIC.test(new URL(url).hostname)) return { type: "image_url", image_url: { url } };
  const r = await safeFetch(url, { signal: AbortSignal.timeout(20_000), headers: { Accept: "image/jpeg,image/png" } });
  if (!r.ok) throw new Error(`Não foi possível ler a fotografia do produto (${r.status}).`);
  const bytes = await readLimited(r, 6 * 1024 * 1024, "Fotografia demasiado grande (máx. 6 MB).");
  const type = imageType(r.headers.get("content-type"), bytes);
  if (!isReadable(type)) throw new Error("A fotografia do produto vem num formato que o modelo não lê.");
  return { type: "image_url", image_url: { url: `data:${type};base64,${Buffer.from(bytes).toString("base64")}` } };
}

export class GatewayError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Pede a um modelo de visão uma resposta em JSON (texto) sobre as imagens dadas. */
export async function gatewayVision(model: string, prompt: string, images: string[], token: string): Promise<string> {
  const parts = await Promise.all(images.map(imagePart));
  const r = await fetch(URL_CHAT, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: [{ type: "text", text: prompt }, ...parts] }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  const json = (await r.json().catch(() => null)) as {
    choices?: { message?: { content?: unknown } }[];
    error?: { message?: string } | string;
  } | null;
  if (!r.ok) {
    const msg = typeof json?.error === "string" ? json.error : json?.error?.message;
    throw new GatewayError(`O AI Gateway da Vercel respondeu ${r.status}${msg ? `: ${String(msg).slice(0, 160)}` : "."}`, r.status);
  }
  const content = json?.choices?.[0]?.message?.content;
  const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((c) => (c as { text?: string }).text ?? "").join("") : "";
  if (!text.trim()) throw new GatewayError("O AI Gateway não devolveu resposta.", 502);
  return text;
}
