import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

// País do visitante a partir do cabeçalho que a Vercel acrescenta a cada pedido (sem cidade nem
// distrito e sem guardar o IP). Fora da Vercel tenta o da Cloudflare; sem nenhum devolve null.
export const getVisitorCountry = createServerFn({ method: "GET" }).handler(async () => {
  const raw = getRequestHeader("x-vercel-ip-country") ?? getRequestHeader("cf-ipcountry") ?? "";
  const code = raw.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && code !== "XX" && code !== "T1" ? code : null;
});
