import { describe, expect, it } from "vitest";
import { byChannel, campaigns, countries, daily, exitPages, funnel, landingPages, paths, platformStats, summarize, toSessions, topProducts, type Hit } from "./traffic";

const h = (s: string, t: string, event: string, path: string, extra: Partial<Hit> = {}): Hit => ({
  session_id: s, event, path, product_id: null, channel: "direto", source: "(direto)", campaign: null, device: "mobile", value: null,
  created_at: `2026-12-08T10:${t}:00Z`, ...extra,
});

const hits: Hit[] = [
  // Visita 1: anúncio Meta → produto → carrinho → checkout → encomenda
  h("a", "00", "view", "/", { channel: "pago-meta", source: "instagram", campaign: "inverno" }),
  h("a", "01", "view", "/produto/p1", { channel: "pago-meta", source: "instagram", campaign: "inverno", product_id: "P1" }),
  h("a", "02", "cart", "/produto/p1", { channel: "pago-meta", source: "instagram", campaign: "inverno", product_id: "P1", value: 50 }),
  h("a", "03", "view", "/encomendar", { channel: "pago-meta", source: "instagram", campaign: "inverno" }),
  h("a", "04", "checkout", "/encomendar", { channel: "pago-meta", source: "instagram", campaign: "inverno" }),
  h("a", "05", "order", "/encomendar", { channel: "pago-meta", source: "instagram", campaign: "inverno", value: 50 }),
  // Visita 2: pesquisa Google, sai logo
  h("b", "00", "view", "/loja", { channel: "pesquisa", source: "google.pt", device: "desktop" }),
  // Visita 3: direto, vê produto e sai
  h("c", "00", "view", "/", {}),
  h("c", "01", "view", "/produto/p2", { product_id: "P2" }),
];

describe("tráfego", () => {
  const s = toSessions(hits);
  it("conta as visitas por país, com desconhecidos à parte", () => {
    const withCountry = toSessions([
      h("x", "00", "view", "/", { country: null }),
      h("x", "01", "view", "/loja", { country: "PT" }),
      h("y", "00", "view", "/", { country: "PT" }),
      h("z", "00", "view", "/", { country: "ES" }),
      h("w", "00", "view", "/"),
    ]);
    expect(withCountry.find((x) => x.id === "x")!.country).toBe("PT");
    expect(countries(withCountry)).toEqual([["PT", 2], ["ES", 1], ["??", 1]]);
  });
  it("agrupa em visitas com percurso e ações", () => {
    expect(s).toHaveLength(3);
    const a = s.find((x) => x.id === "a")!;
    expect(a.pages).toEqual(["/", "/produto/p1", "/encomendar"]);
    expect([a.cart, a.checkout, a.order, a.revenue]).toEqual([true, true, true, 50]);
  });
  it("resumo, funil e canais", () => {
    const t = summarize(s);
    expect(t.sessions).toBe(3);
    expect(t.pageviews).toBe(6);
    expect(t.conversionRate).toBeCloseTo(1 / 3);
    expect(t.bounceRate).toBeCloseTo(1 / 3);
    expect(funnel(s).map((f) => f.n)).toEqual([3, 2, 1, 1, 1]);
    expect(byChannel(s).map((c) => [c.channel, c.sessions])).toEqual([["pago-meta", 1], ["pesquisa", 1], ["direto", 1]]);
  });
  it("entradas, saídas, percursos, campanhas e produtos", () => {
    expect(landingPages(s)[0]).toEqual(["/", 2]);
    expect(exitPages(s).map((x) => x[0])).toContain("/encomendar");
    expect(paths(s)[0]![0]).toMatch(/→/);
    expect(campaigns(s)[0]).toMatchObject({ channel: "pago-meta", campaign: "inverno", orders: 1, revenue: 50 });
    expect(topProducts(s)[0]).toEqual({ id: "P1", views: 1, carts: 1, orders: 1 });
  });
  it("por plataforma e por dia", () => {
    const meta = platformStats(s, "Meta", "2026-12-01");
    expect(meta.paid.orders).toBe(1);
    expect(meta.liveCampaigns).toEqual(["inverno"]);
    expect(platformStats(s, "Google", "2026-12-01").organic.sessions).toBe(1);
    const d = daily(s, 2, Date.parse("2026-12-08T12:00:00Z"));
    expect(d.at(-1)!.total).toBe(3);
  });
});
