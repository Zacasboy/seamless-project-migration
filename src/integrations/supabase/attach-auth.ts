import { createMiddleware } from "@tanstack/react-start";
import { loadSupabase } from "./lazy";

/**
 * Junta a sessão aos pedidos ao servidor. Tem de estar em functionMiddleware (src/start.ts); sem isto,
 * o navegador nunca envia a sessão. O cliente do Supabase só é descarregado no primeiro pedido.
 */
export const attachAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { data } = await (await loadSupabase()).auth.getSession();
  const token = data.session?.access_token;
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});
