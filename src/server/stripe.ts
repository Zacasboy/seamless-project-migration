import Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, OrderRow, PaymentStatus } from "@/integrations/supabase/types";
import { shippingOf } from "@/lib/orders";
import { HOME_COUNTRY, countryName } from "@/lib/countries";
import { taxRegion } from "@/lib/shipping";

// Pagamentos com a página de pagamento da Stripe (Checkout). Só servidor.
// O estado nunca vem do browser nem do conteúdo do aviso: é sempre lido de novo na Stripe.

type Admin = SupabaseClient<Database>;
type PayableOrder = Pick<
  OrderRow,
  | "id"
  | "total"
  | "shipping"
  | "shipping_cost"
  | "currency"
  | "status"
  | "payment_status"
  | "stripe_session_id"
>;
type Line = {
  title: string;
  quantity: number;
  unit_price: number;
  size: string | null;
  color: string | null;
};

let client: Stripe | undefined;

const secretKey = () => process.env["STRIPE_SECRET_KEY"]?.trim() ?? "";

export function stripeConfig() {
  const key = secretKey();
  return { enabled: !!key, test: /^[sr]k_test_/.test(key) };
}

export function stripe(): Stripe {
  const key = secretKey();
  if (!key) throw new Error("STRIPE_SECRET_KEY não está definida.");
  return (client ??= new Stripe(key));
}

export const toCents = (euros: number) => Math.round(Number(euros) * 100);

/** Estados a partir dos quais se pode passar para cada novo estado (avisos repetidos ou fora de ordem não estragam nada). */
export const ALLOWED_FROM: Record<PaymentStatus, PaymentStatus[]> = {
  unpaid: ["failed"],
  processing: ["unpaid"],
  failed: ["unpaid", "processing"],
  paid: ["unpaid", "processing", "failed"],
  partially_refunded: ["unpaid", "processing", "failed", "paid"],
  refunded: ["unpaid", "processing", "failed", "paid", "partially_refunded"],
};

export function statusFromSession(
  s: Pick<Stripe.Checkout.Session, "status" | "payment_status">,
  asyncFailed = false,
): PaymentStatus | null {
  if (s.payment_status === "paid" || s.payment_status === "no_payment_required") return "paid";
  if (s.status !== "complete") return null; // aberta ou expirada: nada foi pago
  return asyncFailed ? "failed" : "processing"; // ex.: referência Multibanco emitida
}

const taxOn = () => process.env["STRIPE_TAX"]?.trim() === "on";

/**
 * Taxa de IVA do país de entrega, para vendas fora de Portugal (regime IOSS). A página da Stripe
 * calcula como se tudo saísse da sede em Portugal e não aplica o IOSS, por isso a taxa vai fixa em
 * cada linha. É criada na Stripe na primeira venda para esse país. Se algo falhar, dá erro: mais
 * vale não abrir o pagamento do que cobrar com o IVA errado.
 * Devolve null para países fora da União (IVA 0 na tabela): a venda não tem IVA, e os direitos de
 * importação são pagos pelo cliente à entrega. undefined = Portugal, segue as regras de sempre.
 */
export async function foreignTaxRate(
  admin: Admin,
  country: string | undefined,
): Promise<string | null | undefined> {
  if (!taxOn() || !country || country === HOME_COUNTRY) return undefined;
  const { data, error } = await admin
    .from("shipping_countries")
    .select("vat_rate")
    .eq("code", country)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`Sem taxa de IVA para ${country}`);
  const percentage = Number(data.vat_rate);
  if (percentage === 0) return null;
  const { data: rates } = await stripe().taxRates.list({
    active: true,
    inclusive: true,
    limit: 100,
  });
  const saved = rates.find(
    (r) => r.metadata?.["loja_pais"] === country && r.percentage === percentage,
  );
  if (saved) return saved.id;
  const created = await stripe().taxRates.create(
    {
      display_name: "IVA",
      description: `IVA ${countryName(country)} (IOSS)`,
      country,
      percentage,
      inclusive: true,
      tax_type: "vat",
      metadata: { loja_pais: country },
    },
    { idempotencyKey: `iva-${country}-${percentage}` },
  );
  return created.id;
}

/**
 * IVA da sessão. A Stripe Tax não calcula a Madeira nem os Açores, por isso essas encomendas usam
 * uma taxa fixa criada na Stripe. Sem essa taxa configurada, segue o cálculo automático.
 */
export function taxFor(postalCode: string | undefined): { automatic: boolean; rate?: string } {
  if (!taxOn()) return { automatic: false };
  const region = taxRegion(postalCode);
  const rate =
    region === "madeira"
      ? process.env["STRIPE_TAX_RATE_MADEIRA"]?.trim()
      : region === "acores"
        ? process.env["STRIPE_TAX_RATE_ACORES"]?.trim()
        : undefined;
  return rate ? { automatic: false, rate } : { automatic: true };
}

export function sessionParams(
  order: PayableOrder,
  lines: Line[],
  opts: { origin: string; email?: string | undefined; foreignRate?: string | null | undefined },
): Stripe.Checkout.SessionCreateParams {
  const back = `${opts.origin}/order-confirmation?encomenda=${order.id}`;
  const tax: { automatic: boolean; rate?: string | undefined } =
    opts.foreignRate === null
      ? { automatic: false }
      : opts.foreignRate
        ? { automatic: false, rate: opts.foreignRate }
        : taxFor(shippingOf(order.shipping).postal_code);
  const rates = tax.rate ? { tax_rates: [tax.rate] } : {};
  const shippingCents = toCents(order.shipping_cost);
  return {
    mode: "payment",
    ui_mode: "hosted_page",
    origin_context: "web",
    integration_identifier: "hosted_web_0001",
    locale: "pt",
    client_reference_id: order.id,
    metadata: { order_id: order.id },
    payment_intent_data: {
      description: `Encomenda ${order.id.slice(0, 8).toUpperCase()}`,
      metadata: { order_id: order.id },
    },
    ...(opts.email ? { customer_email: opts.email } : {}),
    // Os preços da loja já incluem IVA, por isso o imposto nunca aumenta o total.
    ...(tax.automatic ? { automatic_tax: { enabled: true } } : {}),
    line_items: [
      ...lines.map((l) => {
        const detail = [l.color, l.size].filter(Boolean).join(" · ");
        return {
          quantity: l.quantity,
          ...rates,
          price_data: {
            currency: "eur",
            unit_amount: toCents(l.unit_price),
            tax_behavior: "inclusive" as const,
            product_data: { name: l.title, ...(detail ? { description: detail } : {}) },
          },
        };
      }),
      ...(shippingCents > 0
        ? [
            {
              quantity: 1,
              ...rates,
              price_data: {
                currency: "eur",
                unit_amount: shippingCents,
                tax_behavior: "inclusive" as const,
                product_data: { name: "Portes de envio" }, // mesmo IVA dos artigos
              },
            },
          ]
        : []),
    ],
    success_url: back,
    cancel_url: back,
  };
}

/** Grava o estado de uma sessão, já lida da Stripe, na encomenda correspondente. */
export async function applySession(
  admin: Admin,
  session: Stripe.Checkout.Session,
  asyncFailed = false,
): Promise<PaymentStatus | null> {
  const orderId = session.metadata?.["order_id"];
  if (!orderId) return null; // pagamento que não veio da loja
  const { data: order, error } = await admin
    .from("orders")
    .select("id,total,payment_status,stripe_session_id")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!order) throw new Error(`Encomenda ${orderId} não encontrada`);

  const next = statusFromSession(session, asyncFailed);
  if (!next) return order.payment_status;
  // Uma sessão antiga não pode mudar a encomenda, a não ser que tenha mesmo sido paga.
  if (order.stripe_session_id && order.stripe_session_id !== session.id && next !== "paid")
    return order.payment_status;
  if (
    next === "paid" &&
    (session.currency !== "eur" || session.amount_total !== toCents(order.total))
  )
    throw new Error(`Valor pago não coincide com a encomenda ${orderId}`);

  const pi = session.payment_intent;
  const { data: changed, error: upError } = await admin
    .from("orders")
    .update({
      payment_status: next,
      stripe_session_id: session.id,
      stripe_payment_intent_id: typeof pi === "string" ? pi : (pi?.id ?? null),
      ...(next === "paid" ? { paid_at: new Date().toISOString() } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId)
    .in("payment_status", ALLOWED_FROM[next])
    .select("payment_status");
  if (upError) throw new Error(upError.message);
  return changed?.length ? next : order.payment_status;
}

async function applyRefund(admin: Admin, charge: Stripe.Charge) {
  const orderId = charge.metadata?.["order_id"];
  if (!orderId || charge.amount_refunded <= 0) return;
  const next: PaymentStatus = charge.refunded ? "refunded" : "partially_refunded";
  const { error } = await admin
    .from("orders")
    .update({ payment_status: next, updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .in("payment_status", ALLOWED_FROM[next]);
  if (error) throw new Error(error.message);
}

export type PaymentStart = { url: string } | { url: null; status: PaymentStatus };

/** Devolve a página de pagamento da encomenda: reaproveita a que estiver aberta ou cria outra. */
export async function startPayment(
  admin: Admin,
  order: PayableOrder,
  lines: Line[],
  opts: { origin: string; email?: string | undefined },
): Promise<PaymentStart> {
  if (order.status === "cancelled") throw new Error("Esta encomenda foi cancelada.");
  if (order.payment_status !== "unpaid" && order.payment_status !== "failed")
    return { url: null, status: order.payment_status };

  if (order.stripe_session_id) {
    const current = await stripe().checkout.sessions.retrieve(order.stripe_session_id);
    if (current.status === "open" && current.url) return { url: current.url };
    if (current.status === "complete" && order.payment_status !== "failed") {
      const status = await applySession(admin, current);
      if (status && status !== "unpaid") return { url: null, status };
    }
  }

  const foreignRate = await foreignTaxRate(admin, shippingOf(order.shipping).country);
  const session = await stripe().checkout.sessions.create(
    sessionParams(order, lines, { ...opts, foreignRate }),
    // Dois cliques seguidos dão a mesma sessão, nunca dois pagamentos.
    { idempotencyKey: `encomenda-${order.id}-${order.stripe_session_id ?? "1"}` },
  );
  const { error } = await admin
    .from("orders")
    .update({
      stripe_session_id: session.id,
      payment_status: "unpaid",
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id)
    .in("payment_status", ["unpaid", "failed"]);
  if (error) throw new Error(error.message);
  if (!session.url) throw new Error("A Stripe não devolveu a página de pagamento.");
  return { url: session.url };
}

/** Aviso da Stripe (webhook). Devolve o código HTTP: 5xx faz a Stripe tentar de novo. */
export async function handleWebhook(
  request: Request,
  getAdmin: () => Promise<Admin>,
  onPaid?: (admin: Admin, orderId: string) => Promise<void>,
): Promise<number> {
  const secret = process.env["STRIPE_WEBHOOK_SECRET"]?.trim();
  if (!secret || !stripeConfig().enabled) return 503;
  const signature = request.headers.get("stripe-signature");
  if (!signature) return 400;
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = await stripe().webhooks.constructEventAsync(body, signature, secret);
  } catch {
    return 400;
  }
  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
      case "checkout.session.async_payment_failed": {
        const session = await stripe().checkout.sessions.retrieve(event.data.object.id);
        const admin = await getAdmin();
        const status = await applySession(
          admin,
          session,
          event.type === "checkout.session.async_payment_failed",
        );
        const orderId = session.metadata?.["order_id"];
        // O pagamento já está gravado: se o email falhar, o 500 faz a Stripe repetir o aviso.
        if (status === "paid" && orderId) await onPaid?.(admin, orderId);
        break;
      }
      case "charge.refunded":
        await applyRefund(await getAdmin(), await stripe().charges.retrieve(event.data.object.id));
        break;
    }
    return 200;
  } catch (e) {
    console.error("[stripe webhook]", event.type, event.id, (e as Error).message);
    return 500;
  }
}
