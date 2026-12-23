import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ saveOrder: vi.fn(), order: {} as Record<string, unknown> }));
vi.mock("@/lib/order-admin.functions", () => ({ saveOrder: mocks.saveOrder }));
vi.mock("@/integrations/supabase/client", () => {
  const query = (rows: () => unknown[]) => {
    const q = {
      select: () => q,
      order: () => q,
      limit: () => q,
      in: () => q,
      then: (ok: (r: unknown) => unknown) =>
        Promise.resolve({ data: rows(), error: null }).then(ok),
    };
    return q;
  };
  return {
    supabase: {
      from: (t: string) =>
        query(() => (t === "orders" ? [mocks.order] : [{ id: "u1", email: "maria@example.com" }])),
    },
  };
});

import { Route } from "@/routes/_authenticated/admin.encomendas";

beforeEach(() => {
  mocks.saveOrder.mockReset();
  mocks.order = {
    id: "0b7c1c52-6a0e-4c55-9b0b-0d4b0f6f1a11",
    user_id: "u1",
    status: "pending",
    payment_status: "paid",
    total: 49.9,
    created_at: "2026-12-23T10:00:00Z",
    paid_at: null,
    shipping: { name: "Maria Silva" },
    notes: null,
    admin_notes: null,
    carrier: null,
    tracking_number: null,
    tracking_url: null,
    shipped_at: null,
    shipped_email_at: null,
    order_items: [],
  };
});

it("ao marcar como enviada pede o seguimento e envia o email por omissão", async () => {
  mocks.saveOrder.mockResolvedValue({ email: "sent" });
  const Page = Route.options.component!;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "0B7C1C52" }));
  expect(screen.queryByLabelText("Número de seguimento")).toBeNull();

  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "shipped" } });
  fireEvent.change(screen.getByLabelText("Transportadora"), { target: { value: "CTT" } });
  fireEvent.change(screen.getByLabelText("Número de seguimento"), {
    target: { value: "RR123456789PT" },
  });
  expect(screen.getByRole("checkbox")).toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));

  await waitFor(() => expect(mocks.saveOrder).toHaveBeenCalledTimes(1));
  expect(mocks.saveOrder.mock.calls[0]![0].data).toMatchObject({
    status: "shipped",
    carrier: "CTT",
    tracking_number: "RR123456789PT",
    notify: true,
  });
  await waitFor(() => expect(screen.queryByLabelText("Estado")).toBeNull());
});

it("não volta a enviar o email sem ser pedido", async () => {
  Object.assign(mocks.order, { status: "pending", shipped_email_at: "2026-12-23T12:00:00Z" });
  const Page = Route.options.component!;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "0B7C1C52" }));
  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "shipped" } });
  expect(screen.getByRole("checkbox")).not.toBeChecked();
});
