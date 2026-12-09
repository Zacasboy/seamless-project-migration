import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Proteção das funções do painel no servidor: o utilizador tem de ser administrador E ter
 * confirmado a verificação em dois passos nesta sessão (nível "aal2" no token).
 */
export async function requireAdmin(ctx: {
  supabase: SupabaseClient<Database>;
  userId: string;
  claims?: unknown;
}) {
  const { data, error } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  if (error || !data) throw new Error("Só administradores podem usar esta função.");
  if ((ctx.claims as { aal?: string } | undefined)?.aal !== "aal2")
    throw new Error("Confirme a verificação em dois passos para continuar (atualize a página do painel).");
}
