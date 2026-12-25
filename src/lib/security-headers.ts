// Cabeçalhos de segurança aplicados a todas as respostas do servidor.
// A CSP só se aplica em produção: o Vite em desenvolvimento usa scripts e WebSockets próprios.

const SUPABASE = "https://*.supabase.co wss://*.supabase.co";
const GA =
  "https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com";
// CAPTCHA do login (src/components/Turnstile.tsx).
const TURNSTILE = "https://challenges.cloudflare.com";

const csp = (connect = "") =>
  [
    "default-src 'self'",
    // 'unsafe-inline' é necessário para os scripts de hidratação do TanStack Start.
    // 'wasm-unsafe-eval' permite o modelo de remoção de fundo (WebAssembly) do painel.
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://www.googletagmanager.com ${TURNSTILE}`,
    `frame-src 'self' ${TURNSTILE}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob: https:",
    // Vídeos das devoluções, vistos no painel com endereços temporários do Supabase.
    "media-src 'self' blob: https://*.supabase.co",
    `connect-src 'self' ${SUPABASE} ${GA}${connect}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join("; ");

/** Política das páginas da loja. */
export const CSP = csp();
/** No painel, também o ComfyUI no computador do administrador. */
export const ADMIN_CSP = csp(" http://127.0.0.1:* http://localhost:*");

const isAdmin = (path: string) => path === "/admin" || path.startsWith("/admin/");

/** Páginas iguais para todos os visitantes: o servidor não lê a sessão nem cookies para as fazer. */
const PUBLIC_PAGE =
  /^\/(?:$|(?:shop|outfits|contact|terms-and-conditions|privacy-policy)$|product\/[^/]+$)/;

/**
 * Cópia destas páginas na rede da Vercel, perto do cliente: nova durante 1 minuto e, nos 5 seguintes,
 * servida enquanto se faz outra. O navegador continua a perguntar sempre. O stock e o preço são lidos
 * de novo ao pôr no carrinho e ao encomendar. Cada publicação começa com a cache vazia.
 */
export const PAGE_CACHE = "public, max-age=60, stale-while-revalidate=300";

export function withPageCache(request: Request, response: Response): Response {
  if (
    request.method !== "GET" ||
    response.status !== 200 ||
    request.headers.has("authorization") ||
    response.headers.has("set-cookie") ||
    !response.headers.get("content-type")?.includes("text/html") ||
    !PUBLIC_PAGE.test(new URL(request.url).pathname)
  )
    return response;
  const res = new Response(response.body, response);
  res.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  res.headers.set("Vercel-CDN-Cache-Control", PAGE_CACHE);
  return res;
}

export function withSecurityHeaders(response: Response, path = "/"): Response {
  const res = new Response(response.body, response);
  const h = res.headers;
  if (process.env["NODE_ENV"] === "production")
    h.set("Content-Security-Policy", isAdmin(path) ? ADMIN_CSP : CSP);
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  h.delete("X-Powered-By");
  return res;
}
