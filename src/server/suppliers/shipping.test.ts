import { describe, expect, it } from "vitest";
import { aeShippingFee, mapAliExpressFreight, parseMoneyText } from "./aliexpress";
import { mapCjFreight } from "./cj";
import { cheapestShipping, parseDays } from "./types";

describe("portes do fornecedor", () => {
  it("lê valores em texto com vírgula ou ponto", () => {
    expect(parseMoneyText("US $1.99")).toBe(1.99);
    expect(parseMoneyText("€ 2,49")).toBe(2.49);
    expect(parseMoneyText("1.234,50 €")).toBe(1234.5);
    expect(parseMoneyText("€1,234.50")).toBe(1234.5);
    expect(parseMoneyText("")).toBeNull();
  });

  it("AliExpress: texto formatado manda; sem ele, decimal = unidades e inteiro = cêntimos", () => {
    expect(aeShippingFee({ shipping_fee_cent: "1.99", shipping_fee_format: "€1,99" })).toBe(1.99);
    expect(aeShippingFee({ shipping_fee_cent: "1.99" })).toBe(1.99);
    expect(aeShippingFee({ shipping_fee_cent: "199" })).toBe(1.99);
    expect(aeShippingFee({ free_shipping: "true", shipping_fee_cent: "199" })).toBe(0);
    expect(aeShippingFee({})).toBeNull();
  });

  it("AliExpress: escolhe a opção mais barata da resposta embrulhada", () => {
    const s = mapAliExpressFreight({
      success: true,
      delivery_options: {
        delivery_option_d_t_o: [
          {
            company: "Expresso",
            shipping_fee_cent: "8.50",
            shipping_fee_currency: "EUR",
            min_delivery_days: 3,
            max_delivery_days: 6,
          },
          {
            company: "AliExpress Selection Standard",
            shipping_fee_cent: "1.99",
            shipping_fee_format: "€1,99",
            shipping_fee_currency: "EUR",
            min_delivery_days: 7,
            max_delivery_days: 13,
          },
        ],
      },
    });
    expect(s).toEqual({
      cost: 1.99,
      currency: "EUR",
      method: "AliExpress Selection Standard",
      daysMin: 7,
      daysMax: 13,
    });
    expect(mapAliExpressFreight({ success: false })).toBeNull();
  });

  it("CJ: opção mais barata em USD com prazo", () => {
    expect(
      mapCjFreight([
        { logisticName: "DHL", logisticAging: "3-5", logisticPrice: 21.4 },
        { logisticName: "CJPacket Ordinary", logisticAging: "7-12", logisticPrice: "4.71" },
      ]),
    ).toEqual({
      cost: 4.71,
      currency: "USD",
      method: "CJPacket Ordinary",
      daysMin: 7,
      daysMax: 12,
    });
    expect(mapCjFreight([])).toBeNull();
    expect(mapCjFreight(null)).toBeNull();
  });

  it("portes grátis ganham; em empate, a mais rápida", () => {
    const a = { cost: 0, currency: "EUR", method: "a", daysMin: 10, daysMax: 20 };
    const b = { cost: 0, currency: "EUR", method: "b", daysMin: 5, daysMax: 9 };
    expect(cheapestShipping([a, b])?.method).toBe("b");
    expect(parseDays("7–13 dias")).toEqual({ daysMin: 7, daysMax: 13 });
    expect(parseDays(undefined)).toEqual({ daysMin: null, daysMax: null });
  });
});
