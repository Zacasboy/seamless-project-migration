import { describe, expect, it } from "vitest";
import { paidEmail, processingEmail, shippedEmail, type EmailOrder } from "./order-emails";

const SHOP = "https://pallessiani.pt";
const order: EmailOrder = {
  id: "0b7c1c52-6a0e-4c55-9b0b-0d4b0f6f1a11",
  created_at: "2026-12-23T10:00:00Z",
  total: 102.79,
  shipping_cost: 2.99,
  payment_status: "paid",
  carrier: null,
  tracking_number: null,
  tracking_url: null,
  customer: {
    name: "Maria <Silva>",
    email: "maria@example.com",
    phone: "912345678",
    address: "Rua A & B 1, 1000-001 Lisboa",
    nif: "",
  },
  items: [{ title: "Camisa <script>", quantity: 2, unit_price: 49.9, size: "M", color: null }],
};

describe("Emails da encomenda", () => {
  it("a confirmação leva só artigos e dados do cliente, sem número da encomenda", () => {
    const m = paidEmail(order);
    for (const s of ["Olá Maria,", "2 × Camisa <script> (M)", "maria@example.com", "912345678"])
      expect(m.text).toContain(s);
    expect(`${m.subject} ${m.text} ${m.html}`).not.toContain("0B7C1C52");
    expect(m.text).not.toContain("NIF");
    expect(m.text).not.toContain("Transportadora");
  });

  it("o de processamento leva número, valores, vendedor, desistência e garantia", () => {
    const { text } = processingEmail(order, SHOP);
    for (const s of [
      "0B7C1C52",
      "99,80",
      "2,99",
      "102,79",
      "NIF 309736730",
      "14 dias",
      "três anos",
    ])
      expect(text).toContain(s);
    expect(text).toContain("costuma ser atribuída só quando");
    expect(text).toContain(`${SHOP}/account`);
    const known = processingEmail({ ...order, carrier: "CTT" }, SHOP).text;
    expect(known).toContain("Transportadora: CTT");
    expect(known).not.toContain("costuma ser atribuída só quando");
  });

  it("o de envio leva o seguimento e, sem número, não mostra o botão", () => {
    const sent = shippedEmail({ ...order, carrier: "CTT", tracking_number: "RR123456789PT" }, SHOP);
    expect(sent.subject).toBe("A sua encomenda 0B7C1C52 foi enviada");
    expect(sent.html).toContain("https://t.17track.net/pt#nums=RR123456789PT");
    expect(shippedEmail(order, SHOP).html).not.toContain("Seguir a encomenda");
  });

  it("escapa o HTML em todos", () => {
    for (const m of [paidEmail(order), processingEmail(order, SHOP), shippedEmail(order, SHOP)]) {
      expect(m.html).not.toContain("<script>");
      expect(m.html).toContain("Rua A &amp; B 1");
    }
  });
});
