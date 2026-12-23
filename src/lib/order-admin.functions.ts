import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin } from "@/lib/admin-guard";
import { orderUpdateSchema } from "@/lib/tracking";

/** Painel: guarda estado, notas e seguimento e envia ao cliente o email de processamento ou de envio. */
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
    const { shopMailer } = await import("@/server/order-emails");
    return updateOrder(context.supabase, data, shopMailer());
  });
