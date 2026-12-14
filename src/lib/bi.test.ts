import { describe, expect, it } from "vitest";
import {
  behaviour,
  categoryPortfolio,
  politicalClimate,
  rankTows,
  segments,
  type BiProduct,
  type BiView,
} from "@/lib/bi";

const now = Date.parse("2026-12-14T12:00:00Z");
const day = (d: number) => new Date(now - d * 864e5).toISOString();
const prod = (id: string, category: string, price = 50, cost: number | null = 30): BiProduct => ({
  id,
  title: id,
  category,
  gender: "homem",
  price,
  cost,
  stock_status: "in_stock",
  published: true,
  is_demo: false,
});
const view = (product_id: string | null, d: number, extra: Partial<BiView> = {}): BiView => ({
  product_id,
  created_at: day(d),
  event: "view",
  channel: "direto",
  device: "mobile",
  session_id: null,
  ...extra,
});

describe("categoryPortfolio", () => {
  it("classifica por crescimento de visitas e quota relativa", () => {
    const products = [
      prod("a", "Calçado"),
      prod("b", "Camisas"),
      { ...prod("x", "Demo"), is_demo: true },
    ];
    const views = [
      ...Array.from({ length: 30 }, () => view("a", 5)),
      ...Array.from({ length: 10 }, () => view("a", 40)),
      ...Array.from({ length: 5 }, () => view("b", 5)),
      ...Array.from({ length: 20 }, () => view("b", 40)),
    ];
    const rows = categoryPortfolio(products, [], views, now);
    expect(rows.map((r) => r.category)).toEqual(["Calçado", "Camisas"]);
    expect(rows[0]).toMatchObject({ q: "star", growth: 2, relShare: 1, enough: true, margin: 0.4 });
    expect(rows[1]).toMatchObject({ q: "dog", growth: -0.75, enough: true });
  });
  it("sem visitas no período anterior não inventa crescimento", () => {
    const rows = categoryPortfolio(
      [prod("a", "Calçado")],
      [],
      Array.from({ length: 25 }, () => view("a", 5)),
      now,
    );
    expect(rows[0]).toMatchObject({ growth: null, enough: false });
  });
  it("usa a receita quando há vendas e ignora encomendas canceladas", () => {
    const rows = categoryPortfolio(
      [prod("a", "Calçado"), prod("b", "Camisas")],
      [
        { product_id: "b", quantity: 2, unit_price: 40, created_at: day(3), status: "delivered" },
        { product_id: "a", quantity: 9, unit_price: 90, created_at: day(3), status: "cancelled" },
        { product_id: "a", quantity: 9, unit_price: 90, created_at: day(3), status: "pending" },
        { product_id: "a", quantity: 9, unit_price: 90, created_at: day(90), status: "delivered" },
      ],
      [],
      now,
    );
    expect(rows[0]).toMatchObject({ category: "Camisas", revenue: 80, relShare: 1, share: 1 });
    expect(rows[1]!.revenue).toBe(0);
  });
});

describe("behaviour", () => {
  it("conta o funil por sessão", () => {
    const b = behaviour([
      view("a", 1, { session_id: "s1" }),
      view("a", 1, { session_id: "s1", event: "cart" }),
      view(null, 1, { session_id: "s1", event: "order" }),
      view(null, 1, { session_id: "s2", device: "desktop" }),
      view("a", 1, { session_id: null }),
    ]);
    expect(b.sessions).toBe(2);
    expect(b.funnel.map((f) => f.v)).toEqual([2, 1, 1, 0, 1]);
    expect(b.devices).toEqual([
      { k: "mobile", n: 1, orders: 1, rate: 1 },
      { k: "desktop", n: 1, orders: 0, rate: 0 },
    ]);
  });
});

describe("estratégia", () => {
  it("TOWS suspende estratégias sem lado interno e externo ativos", () => {
    const r = rankTows({}, { W2: true, T1: true });
    expect(r.find((t) => t.id === "WT1")!.susp).toBe(true);
    // WO1 liga W1 (5) e O1 (4): média 4,5 de 5. SO1 liga S1, O3 e O1, todos 4.
    expect(r[0]).toMatchObject({ id: "WO1", score: 90 });
    expect(r.find((t) => t.id === "SO1")!.score).toBe(80);
    expect(new Set(r.filter((t) => !t.susp).map((t) => t.score)).size).toBeGreaterThan(1);
  });
  it("clima político responde às ponderações", () => {
    expect(politicalClimate().label).toBe("neutro");
    expect(politicalClimate({ taxa3: 1, def: 1 }).label).toBe("favorável");
    expect(politicalClimate({ taxa3: 5, def: 5, oe27: 1, espr: 1, taxa3o: 1 }).tone).toBe("fail");
  });
  it("segmentos ignoram clientes e produtos de demonstração", () => {
    const s = segments(
      [prod("a", "C", 20), prod("b", "C", 95)],
      [
        {
          segment: "VIP",
          country: "PT",
          lifetime_value: 100,
          marketing_consent: true,
          is_demo: false,
        },
        {
          segment: "VIP",
          country: "PT",
          lifetime_value: 50,
          marketing_consent: false,
          is_demo: true,
        },
      ],
    );
    expect(s.customers).toBe(1);
    expect(s.consent).toBe(1);
    expect(s.bands.map((b) => b.v)).toEqual([1, 0, 0, 1]);
    expect(s.gender).toEqual([{ label: "homem", v: 2 }]);
  });
});
