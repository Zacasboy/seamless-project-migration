import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { foreignCountry } from "@/lib/countries";
import { shippingOf } from "@/lib/orders";
import { shippedEmail, type OrderUpdate } from "@/lib/tracking";
import type { Email } from "@/server/email";

export type EmailResult = "sent" | "skipped" | "not_configured" | "no_address" | "failed";

/**
 * Guarda a encomenda e, se pedido, avisa o cliente do envio. A encomenda fica sempre guardada:
 * um email que falha não desfaz a alteração, só é comunicado ao painel.
 */
export async function updateOrder(
  db: SupabaseClient<Database>,
  input: OrderUpdate,
  mailer: { configured: boolean; siteUrl: string; send: (mail: Email) => Promise<void> },
): Promise<{ email: EmailResult }> {
  const { data: order, error } = await db
    .from("orders")
    .select(
      "id,user_id,shipping,shipped_at,shipped_email_at,order_items(title,quantity,size,color)",
    )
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

  if (!notify || input.status !== "shipped") return { email: "skipped" };
  if (!mailer.configured) return { email: "not_configured" };

  const { data: profile } = await db
    .from("profiles")
    .select("email")
    .eq("id", order.user_id)
    .maybeSingle();
  if (!profile?.email) return { email: "no_address" };

  // Marca antes de enviar: dois pedidos ao mesmo tempo nunca dão dois emails.
  const previous = order.shipped_email_at;
  const claim = db.from("orders").update({ shipped_email_at: now }).eq("id", orderId);
  const { data: claimed, error: claimError } = await (
    previous ? claim.eq("shipped_email_at", previous) : claim.is("shipped_email_at", null)
  ).select("id");
  if (claimError) throw new Error(claimError.message);
  if (!claimed?.length) return { email: "skipped" };

  const sh = shippingOf(order.shipping);
  try {
    const mail = shippedEmail(
      {
        id: order.id,
        carrier: input.carrier,
        tracking_number: input.tracking_number,
        tracking_url: input.tracking_url,
        name: sh.name ?? "",
        address: [
          sh.address,
          [sh.postal_code, sh.city].filter(Boolean).join(" "),
          foreignCountry(sh.country),
        ]
          .filter(Boolean)
          .join(", "),
        items: order.order_items ?? [],
      },
      mailer.siteUrl,
    );
    await mailer.send({ to: profile.email, ...mail });
    return { email: "sent" };
  } catch (e) {
    console.error("[email de envio]", orderId, (e as Error).message);
    const { error: undoError } = await db
      .from("orders")
      .update({ shipped_email_at: previous })
      .eq("id", orderId);
    if (undoError) console.error("[email de envio]", orderId, undoError.message);
    return { email: "failed" };
  }
}
