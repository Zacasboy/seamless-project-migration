// Pedidos a endereços dados pelos fornecedores: só https público, e cada redirecionamento é verificado
// (um endereço público não pode reencaminhar o servidor para uma rede interna).
// Além do nome, confirma no DNS que o domínio não aponta para um endereço privado
// (ex.: "127.0.0.1.nip.io" ou um domínio do atacante que resolve para 169.254.169.254).
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/** Aceita só https para um nome de domínio público (sem IPs, localhost ou nomes internos). */
export function safeUrl(raw: string | URL): URL {
  const u = new URL(raw);
  const host = u.hostname.toLowerCase();
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    (u.port && u.port !== "443") ||
    !host.includes(".") ||
    /^[\d.]+$/.test(host) ||
    host.includes(":") ||
    host.startsWith("[") ||
    /(^|\.)(localhost|local|internal|localdomain|home|lan|intranet|corp)$/.test(host)
  )
    throw new Error("Endereço de fotografia inválido.");
  return u;
}

/** Endereço IP privado, reservado, de loopback, link-local ou de metadados da cloud. */
export function isPrivateIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a = 0, b = 0] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      (a === 169 && b === 254) || // link-local / metadados
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224 // multicast e reservados
    );
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
    if (mapped) return isPrivateIp(mapped[1]!);
    return (
      s === "::" ||
      s === "::1" ||
      /^f[cd]/.test(s) || // fc00::/7 (privados)
      /^fe[89ab]/.test(s) || // fe80::/10 (link-local)
      /^ff/.test(s) || // multicast
      s.startsWith("64:ff9b:") || // NAT64
      s.startsWith("2001:db8") // documentação
    );
  }
  return true;
}

type Resolver = (host: string) => Promise<string[]>;
const dnsResolver: Resolver = async (host) =>
  (await lookup(host, { all: true, verbatim: true })).map((a) => a.address);
let resolver: Resolver = dnsResolver;

/** Só para testes: substitui a resolução DNS. */
export function __setResolverForTests(r: Resolver | null) {
  resolver = r ?? dnsResolver;
}

/** Recusa nomes que, no DNS, apontam para uma rede interna. */
export async function assertPublicHost(host: string) {
  let ips: string[];
  try {
    ips = await resolver(host);
  } catch {
    throw new Error("Endereço de fotografia inválido.");
  }
  if (!ips.length || ips.some(isPrivateIp)) throw new Error("Endereço de fotografia inválido.");
}

/** fetch que segue até 5 redirecionamentos, validando cada destino com safeUrl e no DNS. */
export async function safeFetch(raw: string, init: RequestInit = {}): Promise<Response> {
  let url = safeUrl(raw);
  for (let hop = 0; hop <= 5; hop++) {
    await assertPublicHost(url.hostname);
    const r = await fetch(url.href, { ...init, redirect: "manual" });
    const loc = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (!loc) return r;
    url = safeUrl(new URL(loc, url));
  }
  throw new Error("Demasiados redirecionamentos ao ler a fotografia.");
}

/** Lê o corpo da resposta até `max` bytes; pára e falha logo que passa do limite. */
export async function readLimited(
  res: Response,
  max: number,
  message: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) {
    await res.body?.cancel().catch(() => {});
    throw new Error(message);
  }
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => {});
      throw new Error(message);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}
