import { describe, expect, it } from "vitest";
import { orderUpdateSchema, trackingLink } from "./tracking";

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
