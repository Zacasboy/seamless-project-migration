// Pedidos a endereços dados pelos fornecedores: só https público, e cada redirecionamento é verificado
// (um endereço público não pode reencaminhar o servidor para uma rede interna).

/** Aceita só https para um nome de domínio público (sem IPs, localhost ou nomes internos). */
export function safeUrl(raw: string | URL): URL {
  const u = new URL(raw);
  const host = u.hostname.toLowerCase();
  if (
    u.protocol !== "https:" ||
    !host.includes(".") ||
    /^[\d.]+$/.test(host) ||
    host.includes(":") ||
    host.startsWith("[") ||
    /(^|\.)(localhost|local|internal)$/.test(host)
  )
    throw new Error("Endereço de fotografia inválido.");
  return u;
}

/** fetch que segue até 5 redirecionamentos, validando cada destino com safeUrl. */
export async function safeFetch(raw: string, init: RequestInit = {}): Promise<Response> {
  let url = safeUrl(raw);
  for (let hop = 0; hop <= 5; hop++) {
    const r = await fetch(url.href, { ...init, redirect: "manual" });
    const loc = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (!loc) return r;
    url = safeUrl(new URL(loc, url));
  }
  throw new Error("Demasiados redirecionamentos ao ler a fotografia.");
}
