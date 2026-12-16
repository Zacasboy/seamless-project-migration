import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../supplier-credentials", () => ({
  loadCredential: async () => ({
    accessToken: "tok",
    refreshToken: null,
    expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
  }),
  saveCredential: async () => undefined,
}));

import { __resetAliExpressForTests, aliexpressAdapter, isRateLimit } from "./aliexpress";

const limit = {
  error_response: { code: "ApiCallLimit", msg: "Api access frequency exceeds the limit" },
};
const freight = {
  aliexpress_ds_freight_query_response: {
    result: {
      success: true,
      delivery_options: {
        delivery_option_d_t_o: [
          { company: "Standard", shipping_fee_cent: "1.99", shipping_fee_currency: "EUR" },
        ],
      },
    },
  },
};
const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe("AliExpress: limite de pedidos", () => {
  beforeEach(() => {
    process.env["ALIEXPRESS_APP_KEY"] = "k";
    process.env["ALIEXPRESS_APP_SECRET"] = "s";
    __resetAliExpressForTests({ gapMs: 0, retryMs: [1, 1] });
  });
  afterEach(() => vi.restoreAllMocks());

  it("reconhece a mensagem de excesso de pedidos", () => {
    expect(isRateLimit("AliExpress: Api access frequency exceeds the limit")).toBe(true);
    expect(isRateLimit("A AliExpress respondeu 429")).toBe(true);
    expect(isRateLimit("AliExpress: DELIVERY_RATE_LIMIT_FOR_SINGLE_PRODUCT")).toBe(true);
    expect(isRateLimit("AliExpress: Invalid access token")).toBe(false);
  });

  it("repete o pedido recusado por excesso e devolve os portes", async () => {
    const f = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(reply(limit))
      .mockResolvedValueOnce(reply(freight));
    const s = await aliexpressAdapter.fetchShipping!("1005006123456789", "123");
    expect(s?.cost).toBe(1.99);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("desiste depois das repetições e mostra o erro", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => reply(limit));
    await expect(aliexpressAdapter.fetchShipping!("1005006123456789", null)).rejects.toThrow(
      /frequency/,
    );
  });

  it("resposta sem sucesso por limite repete; sem envio para PT devolve null", async () => {
    const busy = {
      aliexpress_ds_freight_query_response: {
        result: { success: false, msg: "Api access frequency exceeds the limit" },
      },
    };
    const none = {
      aliexpress_ds_freight_query_response: {
        result: { success: false, msg: "No delivery options available" },
      },
    };
    const f = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(reply(busy))
      .mockResolvedValueOnce(reply(freight));
    expect((await aliexpressAdapter.fetchShipping!("1005006123456789", null))?.cost).toBe(1.99);
    expect(f).toHaveBeenCalledTimes(2);
    f.mockReset().mockResolvedValueOnce(reply(none));
    expect(await aliexpressAdapter.fetchShipping!("1005006123456789", null)).toBeNull();
  });

  it("limite por produto (508) repete; DELIVERY_NOT_AVAILABLE_TO_YOUR_ADDRESS = sem envio", async () => {
    const res = (result: unknown) => reply({ aliexpress_ds_freight_query_response: { result } });
    const f = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        res({ success: false, code: 508, msg: "DELIVERY_RATE_LIMIT_FOR_SINGLE_PRODUCT" }),
      )
      .mockResolvedValueOnce(reply(freight));
    expect((await aliexpressAdapter.fetchShipping!("1005006123456789", null))?.cost).toBe(1.99);
    expect(f).toHaveBeenCalledTimes(2);
    f.mockReset().mockResolvedValueOnce(
      res({ success: false, msg: "DELIVERY_NOT_AVAILABLE_TO_YOUR_ADDRESS" }),
    );
    expect(await aliexpressAdapter.fetchShipping!("1005006123456789", null)).toBeNull();
  });
});
