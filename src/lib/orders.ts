import type { OrderStatus, PaymentStatus, ShippingInfo } from "@/integrations/supabase/types";

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: string }> = {
  pending: { label: "Por confirmar", tone: "warn" },
  confirmed: { label: "Confirmada", tone: "info" },
  shipped: { label: "Enviada", tone: "info" },
  delivered: { label: "Entregue", tone: "pass" },
  cancelled: { label: "Cancelada", tone: "none" },
};

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: string }> = {
  unpaid: { label: "Por pagar", tone: "warn" },
  processing: { label: "A aguardar pagamento", tone: "info" },
  paid: { label: "Paga", tone: "pass" },
  failed: { label: "Pagamento falhou", tone: "fail" },
  partially_refunded: { label: "Reembolso parcial", tone: "info" },
  refunded: { label: "Reembolsada", tone: "none" },
};

export const canPay = (o: { status: string; payment_status: PaymentStatus }) =>
  o.status !== "cancelled" && (o.payment_status === "unpaid" || o.payment_status === "failed");

export const statusLabel = (s: string) => ORDER_STATUS[s as OrderStatus]?.label ?? s;
export const statusTone = (s: string) => ORDER_STATUS[s as OrderStatus]?.tone ?? "none";

/**
 * Estados que o cliente vê. "Por confirmar" é trabalho interno do painel: enquanto a encomenda
 * não é confirmada, o cliente vê só o pagamento ou, sem pagamento online, "Recebida".
 */
export function customerStatuses(
  o: { status: string; payment_status: PaymentStatus },
  online: boolean,
): { label: string; tone: string }[] {
  const payment =
    o.status !== "cancelled" && (online || o.payment_status !== "unpaid")
      ? [PAYMENT_STATUS[o.payment_status]]
      : [];
  if (o.status !== "pending")
    return [{ label: statusLabel(o.status), tone: statusTone(o.status) }, ...payment];
  return payment.length ? payment : [{ label: "Recebida", tone: "info" }];
}

export const shippingOf = (v: unknown): ShippingInfo =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as ShippingInfo) : {};

export const orderRef = (id: string) => id.slice(0, 8).toUpperCase();

export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("pt-PT", { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(iso),
  );
