import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin } from "@/lib/admin-guard";
import { SITE } from "@/lib/site";
import { orderUpdateSchema } from "@/lib/tracking";

/** Painel: guarda estado, notas e seguimento e envia o email de envio ao cliente. */
export const saveOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => {
    const r = orderUpdateSchema.safeParse(d);
    if (!r.success) throw new Error(r.error.issues[0]?.message ?? "Dados inválidos.");
    return r.data;
  })
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { updateOrder } = await import("@/server/order-shipping");
    const { emailConfigured, sendEmail } = await import("@/server/email");
    const { getRequestUrl } = await import("@tanstack/react-start/server");
    return updateOrder(context.supabase, data, {
      configured: emailConfigured(),
      siteUrl: SITE.url || getRequestUrl().origin,
      send: sendEmail,
    });
  });
