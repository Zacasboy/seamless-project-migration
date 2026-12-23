import { describe, expect, it } from "vitest";
import type { OrderStatus, PaymentStatus } from "@/integrations/supabase/types";
import { ORDER_STATUS, PAYMENT_STATUS, customerStatuses } from "./orders";

const labels = (status: OrderStatus, payment_status: PaymentStatus, online = true) =>
  customerStatuses({ status, payment_status }, online).map((s) => s.label);

describe("Estados vistos pelo cliente", () => {
  it("nunca mostra «Por confirmar»", () => {
    for (const status of Object.keys(ORDER_STATUS) as OrderStatus[])
      for (const payment of Object.keys(PAYMENT_STATUS) as PaymentStatus[])
        for (const online of [true, false]) {
          const l = labels(status, payment, online);
          expect(l).not.toContain("Por confirmar");
          expect(l.length).toBeGreaterThan(0);
        }
  });

  it("mostra só o pagamento enquanto a encomenda não é confirmada", () => {
    expect(labels("pending", "paid")).toEqual(["Paga"]);
    expect(labels("pending", "unpaid")).toEqual(["Por pagar"]);
    expect(labels("pending", "unpaid", false)).toEqual(["Recebida"]);
  });

  it("mantém os restantes estados", () => {
    expect(labels("shipped", "paid")).toEqual(["Enviada", "Paga"]);
    expect(labels("cancelled", "paid")).toEqual(["Cancelada"]);
  });
});
