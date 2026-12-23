import { describe, expect, it } from "vitest";
import { cjStockResult } from "./suppliers/cj";
import { isGone } from "./suppliers/aliexpress";
import { stockHealth } from "./stock-health";
import { matchColors, unmatchedOptions, variantsFor } from "./variant-match";

const pairs = (options: string[], raws: string[]) => Object.fromEntries(matchColors(options, raws));

describe("cores da loja e do fornecedor", () => {
  it("liga nomes traduzidos, com códigos e em pinyin (casos reais do catálogo)", () => {
    expect(
      pairs(
        ["Damasco", "Café", "Azul-marinho"],
        ["PSM8502-Apricot", "PSM8502-Coffee", "PSM8502-Navy"],
      ),
    ).toEqual({
      Damasco: ["PSM8502-Apricot"],
      Café: ["PSM8502-Coffee"],
      "Azul-marinho": ["PSM8502-Navy"],
    });
    expect(pairs(["Preto", "Caqui"], ["heise", "kase"])).toEqual({
      Preto: ["heise"],
      Caqui: ["kase"],
    });
    expect(pairs(["Kd503", "Kd502"], ["KD502", "KD503"])).toEqual({
      Kd503: ["KD503"],
      Kd502: ["KD502"],
    });
    expect(pairs(["Azul-acinzentado", "Preto-acinzentado"], ["blue grey", "grey black"])).toEqual({
      "Azul-acinzentado": ["blue grey"],
      "Preto-acinzentado": ["grey black"],
    });
    expect(pairs(["Damasco", "Caqui"], ["Apricot color", "Cáqui", "KHAKI"])["Caqui"]).toEqual([
      "Cáqui",
      "KHAKI",
    ]);
  });

  it("por eliminação só quando sobra uma de cada lado", () => {
    expect(pairs(["Cru", "Castanho"], ["Brown", "off-white"])["Cru"]).toEqual(["off-white"]);
    expect(pairs(["Cru", "Castanho"], ["Brown", "off-white", "Mint"])["Cru"]).toEqual([]);
  });

  it("não confunde claro e escuro", () => {
    const r = pairs(["Cinzento", "Cinzento escuro"], ["Gray", "Dark Gray"]);
    expect(r).toEqual({ Cinzento: ["Gray"], "Cinzento escuro": ["Dark Gray"] });
  });

  it("variantes e opções sem correspondência", () => {
    const product = { size_options: ["M", "XS"], color_options: ["Preto", "Verde", "Rosa"] };
    const vs = [
      { id: "1", size: "M", color: "Black" },
      { id: "2", size: "L", color: "Black" },
    ];
    expect(variantsFor(product, vs, { size: "m", color: "Preto" }).map((v) => v.id)).toEqual(["1"]);
    expect(unmatchedOptions(product, vs)).toEqual({ sizes: ["XS"], colors: ["Verde", "Rosa"] });
  });
});

describe("respostas dos fornecedores", () => {
  it("ITEM_ID_NOT_FOUND é um artigo retirado", () => {
    expect(isGone(new Error(), "AliExpress: ITEM_ID_NOT_FOUND")).toBe(true);
    expect(isGone(new Error(), "AliExpress: ApiCallLimit")).toBe(false);
  });

  it("CJ sem quantidades é um erro, não stock disponível", () => {
    expect(() => cjStockResult("P", [{ vid: "1" }])).toThrow(/quantidades/);
    expect(() => cjStockResult("P", [])).toThrow(/quantidades/);
    const r = cjStockResult("P", [
      { vid: "1", inventory: [{ countryCode: "CN", totalInventory: 4 }] },
      { vid: "2", inventory: [] },
    ]);
    expect(r.variants.map((v) => [v.stock, v.available])).toEqual([
      [4, true],
      [0, false],
    ]);
  });
});

describe("quadro do stock confirmado", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  const product = (id: string) => ({
    id,
    title: id,
    stock_status: "in_stock",
    size_options: ["M"],
    color_options: ["Preto"],
  });
  const link = (product_id: string, extra: object = {}) => ({
    product_id,
    external_variants: [
      { id: "1", sku: null, size: "M", color: "Black", stock: 1, available: true },
    ],
    last_checked_at: "2026-12-23T05:48:00Z",
    last_error: null,
    suppliers: { name: "AliExpress" },
    ...extra,
  });
  it("conta e explica o que não está confirmado", () => {
    const h = stockHealth(
      [
        product("bom"),
        product("antigo"),
        product("erro"),
        { ...product("cor"), color_options: ["Preto", "Rosa"] },
      ],
      [
        link("bom"),
        link("antigo", { last_checked_at: "2026-12-16T00:00:00Z" }),
        link("erro", { last_error: "limite" }),
        link("cor"),
      ],
      now,
    );
    expect([h.confirmed, h.total]).toEqual([1, 4]);
    expect(h.issues.map((i) => [i.productId, i.retry])).toEqual([
      ["antigo", true],
      ["erro", true],
      ["cor", false],
    ]);
    expect(h.issues[2]!.problem).toContain("Rosa");
  });
});
