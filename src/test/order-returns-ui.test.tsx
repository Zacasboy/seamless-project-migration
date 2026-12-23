import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ prepare: vi.fn(), request: vi.fn(), upload: vi.fn() }));
vi.mock("@/lib/returns.functions", () => ({
  prepareReturnUploads: mocks.prepare,
  requestReturn: mocks.request,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ uploadToSignedUrl: mocks.upload }) } },
}));

import { OrderReturns } from "@/components/OrderReturns";

const order = {
  id: "0b7c1c52-6a0e-4c55-9b0b-0d4b0f6f1a11",
  status: "delivered",
  payment_status: "paid",
  delivered_at: new Date().toISOString(),
  order_items: [{ id: "i1", title: "Camisa", quantity: 1, size: "M", color: null }],
};
const show = (over = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OrderReturns
        order={{ ...order, ...over }}
        requests={[]}
        email="maria@example.com"
        name="Maria Silva"
      />
    </QueryClientProvider>,
  );

beforeEach(() => {
  mocks.prepare.mockReset().mockResolvedValue([{ path: "o/1.mp4", token: "t" }]);
  mocks.upload.mockReset().mockResolvedValue({ error: null });
  mocks.request.mockReset().mockResolvedValue({ createdAt: order.delivered_at, emailed: true });
});

it("desistir: sem motivo nem vídeo, com um só botão de confirmação", async () => {
  show();
  fireEvent.click(screen.getByRole("button", { name: "Desistir da compra" }));
  expect(screen.queryByLabelText(/Vídeo/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar desistência" }));
  expect(await screen.findByRole("status")).toHaveTextContent("maria@example.com");
  expect(mocks.request.mock.calls[0]![0].data).toMatchObject({
    kind: "withdrawal",
    name: "Maria Silva",
    items: [{ id: "i1", quantity: 1 }],
  });
});

it("defeito: pede o vídeo, envia-o e não o repete se o pedido falhar", async () => {
  mocks.request.mockRejectedValueOnce(new Error("Sem ligação"));
  show();
  fireEvent.click(screen.getByRole("button", { name: "Artigo com defeito ou errado" }));
  fireEvent.change(screen.getByLabelText("Descrição do problema"), {
    target: { value: "Veio com um rasgão" },
  });
  const send = () => fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
  send();
  expect(await screen.findByRole("alert")).toHaveTextContent("Junte o vídeo");

  const video = new File(["x"], "abertura.mp4", { type: "video/mp4" });
  fireEvent.change(screen.getByLabelText(/Vídeo da abertura da/), { target: { files: [video] } });
  send();
  expect(await screen.findByText("Sem ligação")).toBeInTheDocument();
  send();
  await screen.findByRole("status");
  expect(mocks.upload).toHaveBeenCalledTimes(1);
  const [a, b] = mocks.request.mock.calls.map((c) => c[0].data);
  expect(a.id).toBe(b.id);
  expect(b).toMatchObject({ kind: "defective", evidence: ["o/1.mp4"], noVideo: false });
});

it("antes do envio só mostra a desistência, e nada numa encomenda por pagar", async () => {
  const { unmount } = show({ status: "pending", delivered_at: null });
  expect(screen.getAllByRole("button")).toHaveLength(1);
  unmount();
  show({ status: "pending", payment_status: "unpaid", delivered_at: null });
  await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
});
