import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { paidEmail, type EmailOrder } from "@/lib/order-emails";
import { foreignCountry } from "@/lib/countries";
import { shippingOf } from "@/lib/orders";
import { SITE } from "@/lib/site";
import { emailConfigured, sendEmail, type Email } from "@/server/email";

// Envio dos emails da encomenda, cada um registado na sua coluna para nunca sair em duplicado.

type Db = SupabaseClient<Database>;
type Column = "paid_email_at" | "processing_email_at" | "shipped_email_at";

export type EmailResult = "sent" | "skipped" | "not_configured" | "no_address" | "failed";
export type Mailer = {
  configured: boolean;
  siteUrl: string;
  send: (mail: Email) => Promise<void>;
};

export const shopMailer = (): Mailer => ({
  configured: emailConfigured(),
  siteUrl: SITE.url || "https://pallessiani.pt",
  send: sendEmail,
});

/** Lê a encomenda e envia o email. `previous` é o valor da coluna que quem chama conhece: se já mudou, não envia. */
export async function sendOrderEmail(
  db: Db,
  orderId: string,
  column: Column,
  previous: string | null,
  mailer: Mailer,
  build: (order: EmailOrder) => Omit<Email, "to">,
): Promise<EmailResult> {
  if (!mailer.configured) return "not_configured";
  const { data: order, error } = await db
    .from("orders")
    .select(
      "id,user_id,created_at,total,shipping_cost,payment_status,shipping,carrier,tracking_number,tracking_url,order_items(title,quantity,unit_price,size,color)",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!order) throw new Error("Encomenda não encontrada.");
  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("email")
    .eq("id", order.user_id)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  if (!profile?.email) return "no_address";

  // Marca antes de enviar: dois pedidos ao mesmo tempo nunca dão dois emails.
  const mark = (value: string | null) =>
    db
      .from("orders")
      .update({ [column]: value } as Partial<Record<Column, string | null>>)
      .eq("id", orderId);
  const claim = mark(new Date().toISOString());
  const { data: claimed, error: claimError } = await (
    previous ? claim.eq(column, previous) : claim.is(column, null)
  ).select("id");
  if (claimError) throw new Error(claimError.message);
  if (!claimed?.length) return "skipped";

  const sh = shippingOf(order.shipping);
  try {
    const mail = build({
      ...order,
      total: Number(order.total),
      shipping_cost: Number(order.shipping_cost),
      customer: {
        name: sh.name ?? "",
        email: profile.email,
        phone: sh.phone ?? "",
        address: [
          sh.address,
          [sh.postal_code, sh.city, sh.state].filter(Boolean).join(" "),
          foreignCountry(sh.country),
        ]
          .filter(Boolean)
          .join(", "),
        nif: sh.nif ?? "",
      },
      items: (order.order_items ?? []).map((i) => ({ ...i, unit_price: Number(i.unit_price) })),
    });
    await mailer.send({ to: profile.email, ...mail });
    return "sent";
  } catch (e) {
    console.error("[email da encomenda]", column, orderId, (e as Error).message);
    const { error: undoError } = await mark(previous);
    if (undoError) console.error("[email da encomenda]", column, orderId, undoError.message);
    return "failed";
  }
}

/** Confirmação da compra, uma única vez, quando o pagamento fica gravado. */
export async function confirmPurchase(
  admin: Db,
  orderId: string,
  mailer: Mailer = shopMailer(),
): Promise<EmailResult> {
  const { data: order, error } = await admin
    .from("orders")
    .select("status,payment_status,paid_email_at")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (
    !order ||
    order.payment_status !== "paid" ||
    order.status === "cancelled" ||
    order.paid_email_at
  )
    return "skipped";
  return sendOrderEmail(admin, orderId, "paid_email_at", null, mailer, paidEmail);
}
