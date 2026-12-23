import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { processingEmail, shippedEmail } from "@/lib/order-emails";
import type { OrderUpdate } from "@/lib/tracking";
import { sendOrderEmail, type EmailResult, type Mailer } from "@/server/order-emails";

/**
 * Guarda a encomenda e, se pedido, envia o email do novo estado (processamento ou envio).
 * A encomenda fica sempre guardada: um email que falha não desfaz a alteração, só é comunicado
 * ao painel.
 */
export async function updateOrder(
  db: SupabaseClient<Database>,
  input: OrderUpdate,
  mailer: Mailer,
): Promise<{ email: EmailResult }> {
  const { data: order, error } = await db
    .from("orders")
    .select("id,shipped_at,processing_email_at,shipped_email_at")
    .eq("id", input.orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!order) throw new Error("Encomenda não encontrada.");

  const { orderId, notify, ...fields } = input;
  const now = new Date().toISOString();
  const { data: saved, error: saveError } = await db
    .from("orders")
    .update({
      ...fields,
      ...(input.status === "shipped" && !order.shipped_at ? { shipped_at: now } : {}),
      updated_at: now,
    })
    .eq("id", orderId)
    .select("id");
  if (saveError) throw new Error(saveError.message);
  if (!saved?.length) throw new Error("A encomenda não foi alterada.");

  if (notify && input.status === "confirmed")
    return {
      email: await sendOrderEmail(
        db,
        orderId,
        "processing_email_at",
        order.processing_email_at,
        mailer,
        (o) => processingEmail(o, mailer.siteUrl),
      ),
    };
  if (notify && input.status === "shipped")
    return {
      email: await sendOrderEmail(
        db,
        orderId,
        "shipped_email_at",
        order.shipped_email_at,
        mailer,
        (o) => shippedEmail(o, mailer.siteUrl, !order.processing_email_at),
      ),
    };
  return { email: "skipped" };
}
