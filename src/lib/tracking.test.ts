import { describe, expect, it } from "vitest";
import { orderUpdateSchema, shippedEmail, trackingLink } from "./tracking";

const base = {
  orderId: "0b7c1c52-6a0e-4c55-9b0b-0d4b0f6f1a11",
  status: "shipped",
  admin_notes: "",
  carrier: " CTT ",
  tracking_number: "rr 123 456 789 pt",
  tracking_url: "",
  notify: true,
};

describe("Dados de envio", () => {
  it("limpa espaços, põe em maiúsculas e guarda vazios como null", () => {
    expect(orderUpdateSchema.parse(base)).toMatchObject({
      carrier: "CTT",
      tracking_number: "RR123456789PT",
      tracking_url: null,
      admin_notes: null,
    });
    expect(orderUpdateSchema.parse({ ...base, tracking_number: "" }).tracking_number).toBeNull();
  });

  it("recusa números e ligações inválidos", () => {
    for (const bad of [
      { tracking_number: "<b>1234" },
      { tracking_url: "javascript:alert(1)" },
      { tracking_url: "http://ctt.pt" },
      { status: "paga" },
    ])
      expect(orderUpdateSchema.safeParse({ ...base, ...bad }).success).toBe(false);
  });

  it("usa a ligação indicada e, sem ela, o 17TRACK", () => {
    expect(trackingLink({ tracking_number: "AB1234", tracking_url: "https://x.pt/1" })).toBe(
      "https://x.pt/1",
    );
    expect(trackingLink({ tracking_number: "AB1234", tracking_url: null })).toBe(
      "https://t.17track.net/pt#nums=AB1234",
    );
    expect(trackingLink({ tracking_number: null, tracking_url: null })).toBeNull();
  });
});

describe("Email de envio", () => {
  const order = {
    id: base.orderId,
    carrier: "CTT",
    tracking_number: "RR123456789PT",
    tracking_url: null,
    name: "Maria <Silva>",
    address: "Rua A & B 1, 1000-001 Lisboa",
    items: [{ title: "Camisa <script>", quantity: 2, size: "M", color: null }],
  };

  it("leva referência, seguimento, artigos e ligação à conta", () => {
    const m = shippedEmail(order, "https://pallessiani.pt");
    expect(m.subject).toBe("A sua encomenda 0B7C1C52 foi enviada");
    for (const body of [m.text, m.html]) {
      expect(body).toContain("Olá Maria,");
      expect(body).toContain("RR123456789PT");
      expect(body).toContain("https://pallessiani.pt/account");
    }
    expect(m.text).toContain("2 × Camisa <script> (M)");
  });

  it("escapa o HTML", () => {
    const { html } = shippedEmail(order, "https://pallessiani.pt");
    expect(html).not.toContain("<script>");
    expect(html).toContain("Rua A &amp; B 1");
  });

  it("sem número não mostra o botão de seguimento", () => {
    const m = shippedEmail({ ...order, tracking_number: null }, "https://pallessiani.pt");
    expect(m.html).not.toContain("Seguir a encomenda");
    expect(m.text).not.toContain("17track");
  });
});
