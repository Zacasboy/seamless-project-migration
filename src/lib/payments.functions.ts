import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const orderIdSchema = z.object({ orderId: z.string().uuid() });

const ORDER_COLUMNS =
  "id,user_id,total,shipping,shipping_cost,currency,status,payment_status,stripe_session_id,order_items(title,quantity,unit_price,size,color)";

/** Diz à loja se o pagamento online está ligado. Não devolve chaves. */
export const paymentInfo = createServerFn({ method: "GET" }).handler(async () => {
  const { stripeConfig } = await import("@/server/stripe");
  return stripeConfig();
});

/** Cria (ou reabre) a página de pagamento da Stripe para uma encomenda do próprio cliente. */
export const payOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => orderIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: order } = await context.supabase
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("id", data.orderId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!order) throw new Error("Encomenda não encontrada.");
    if (order.status === "cancelled") throw new Error("Esta encomenda foi cancelada.");
    const { startPayment } = await import("@/server/stripe");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getRequestUrl } = await import("@tanstack/react-start/server");
    const email = context.claims["email"];
    try {
      return await startPayment(supabaseAdmin, order, order.order_items ?? [], {
        origin: getRequestUrl().origin,
        email: typeof email === "string" && email ? email : undefined,
      });
    } catch (e) {
      console.error("[payOrder]", (e as Error).message);
      throw new Error("Não foi possível abrir o pagamento. Tente de novo dentro de momentos.");
    }
  });

/** Estado do pagamento para a página de regresso. Pergunta à Stripe se o aviso ainda não chegou. */
export const orderPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => orderIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: order } = await context.supabase
      .from("orders")
      .select("id,status,payment_status,stripe_session_id")
      .eq("id", data.orderId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!order) return null;
    const { stripeConfig, stripe, applySession } = await import("@/server/stripe");
    let status = order.payment_status;
    if (stripeConfig().enabled && order.stripe_session_id && status === "unpaid") {
      try {
        const session = await stripe().checkout.sessions.retrieve(order.stripe_session_id);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        status = (await applySession(supabaseAdmin, session)) ?? status;
      } catch (e) {
        console.error("[orderPayment]", (e as Error).message);
      }
    }
    return { status, cancelled: order.status === "cancelled", online: stripeConfig().enabled };
  });
