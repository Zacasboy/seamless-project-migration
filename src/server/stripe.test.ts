import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import Stripe from "stripe";
import { COUNTRY_CODES } from "@/lib/countries";
import { EU_MAX_GOODS, SHIPPING_COST } from "@/lib/shipping";
import {
  applySession,
  foreignTaxRate,
  handleWebhook,
  sessionParams,
  startPayment,
  statusFromSession,
  stripe,
  stripeConfig,
  toCents,
} from "./stripe";

const ORDER = "11111111-2222-3333-4444-555555555555";
const SECRET = "whsec_teste";

type Row = Record<string, unknown>;

// Base de dados simulada com uma encomenda e a mesma condição de estado da consulta real.
function fakeAdmin(row: Row) {
  const admin = {
    from: () => ({
      select: () => ({
        eq: (_c: string, id: string) => ({
          maybeSingle: async () => ({ data: id === row["id"] ? { ...row } : null, error: null }),
        }),
      }),
      update: (patch: Row) => ({
        eq: (_c: string, id: string) => ({
          in: (col: string, allowed: unknown[]) => {
            const hit = id === row["id"] && allowed.includes(row[col]);
            if (hit) Object.assign(row, patch);
            const result = { data: hit ? [{ ...row }] : [], error: null };
            return Object.assign(Promise.resolve(result), { select: async () => result });
          },
        }),
      }),
    }),
  };
  return admin as unknown as Parameters<typeof applySession>[0];
}

const row = (over: Row = {}): Row => ({
  id: ORDER,
  total: 59.9,
  shipping: { postal_code: "1100-048" },
  shipping_cost: 0,
  currency: "EUR",
  status: "pending",
  payment_status: "unpaid",
  stripe_session_id: "cs_1",
  ...over,
});

const session = (over: Row = {}) =>
  ({
    id: "cs_1",
    status: "complete",
    payment_status: "paid",
    currency: "eur",
    amount_total: 5990,
    payment_intent: "pi_1",
    metadata: { order_id: ORDER },
    ...over,
  }) as unknown as Stripe.Checkout.Session;

const asOrder = (r: Row) => r as unknown as Parameters<typeof startPayment>[1];
const LINES = [{ title: "Camisa", quantity: 2, unit_price: 29.95, size: "M", color: "Azul" }];

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "rk_test_exemplo");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("configuração", () => {
  it("fica desligada sem chave e reconhece o modo de teste", () => {
    expect(stripeConfig()).toEqual({ enabled: true, test: true });
    vi.stubEnv("STRIPE_SECRET_KEY", "rk_live_exemplo");
    expect(stripeConfig()).toEqual({ enabled: true, test: false });
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    expect(stripeConfig().enabled).toBe(false);
  });
});

describe("sessionParams", () => {
  const opts = { origin: "https://x.pt" };

  it("usa cêntimos, preços com IVA incluído e nenhum método de pagamento fixo", () => {
    const p = sessionParams(asOrder(row()), LINES, opts);
    expect(p.line_items?.[0]).toMatchObject({
      quantity: 2,
      price_data: { currency: "eur", unit_amount: 2995, tax_behavior: "inclusive" },
    });
    expect(p.line_items).toHaveLength(1);
    expect(p).not.toHaveProperty("payment_method_types");
    expect(p).not.toHaveProperty("automatic_tax");
  });

  it("junta os portes e a soma das linhas é o total da encomenda", () => {
    const order = asOrder(row({ total: 62.89, shipping_cost: SHIPPING_COST }));
    const items = sessionParams(order, LINES, opts).line_items ?? [];
    const sum = items.reduce((t, i) => t + (i.quantity ?? 0) * (i.price_data?.unit_amount ?? 0), 0);
    expect(items[1]?.price_data?.product_data?.name).toBe("Portes de envio");
    expect(sum).toBe(toCents(order.total));
  });

  it("usa a taxa das ilhas pelo código postal e a Stripe Tax no continente", () => {
    vi.stubEnv("STRIPE_TAX", "on");
    vi.stubEnv("STRIPE_TAX_RATE_MADEIRA", "txr_m");
    vi.stubEnv("STRIPE_TAX_RATE_ACORES", "txr_a");
    const at = (postal_code: string) =>
      sessionParams(
        asOrder(row({ shipping: { postal_code }, shipping_cost: SHIPPING_COST })),
        LINES,
        opts,
      );
    expect(at("1100-048").automatic_tax).toEqual({ enabled: true });
    expect(at("1100-048").line_items?.some((l) => "tax_rates" in l)).toBe(false);
    for (const [cp, rate] of [
      ["9000-064", "txr_m"],
      ["9400-162", "txr_m"],
      ["9500-150", "txr_a"],
      ["9980-024", "txr_a"],
    ] as const) {
      expect(at(cp)).not.toHaveProperty("automatic_tax");
      expect(at(cp).line_items?.map((l) => l.tax_rates)).toEqual([[rate], [rate]]);
    }
    vi.stubEnv("STRIPE_TAX_RATE_ACORES", "");
    expect(at("9500-150").automatic_tax).toEqual({ enabled: true });
  });

  it("os portes e o limite mostrados na loja são os que a base de dados cobra", () => {
    const read = (f: string) => readFileSync(`supabase/migrations/${f}.sql`, "utf8");
    const eu = read("20261224090000_shipping_countries");
    const outside = read("20261224210000_shipping_us_br");
    expect(eu).toContain(`('PT', ${SHIPPING_COST}, 23, true)`);
    expect(outside).toContain(`set max_goods = ${EU_MAX_GOODS} where vat_rate > 0`);
    for (const code of COUNTRY_CODES) expect(eu + outside).toContain(`('${code}', `);
  });
});

describe("IVA de outro país", () => {
  const db = (vat_rate: number | null) =>
    ({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: vat_rate === null ? null : { vat_rate },
              error: null,
            }),
          }),
        }),
      }),
    }) as unknown as Parameters<typeof foreignTaxRate>[0];
  const list = (data: Row[]) =>
    vi
      .spyOn(stripe().taxRates, "list")
      .mockResolvedValue({ data } as unknown as Awaited<ReturnType<Stripe["taxRates"]["list"]>>);

  it("não mexe em Portugal nem com o IVA desligado", async () => {
    const spy = list([]);
    expect(await foreignTaxRate(db(21), "ES")).toBeUndefined();
    vi.stubEnv("STRIPE_TAX", "on");
    expect(await foreignTaxRate(db(23), "PT")).toBeUndefined();
    expect(await foreignTaxRate(db(23), undefined)).toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  });

  it("reaproveita a taxa do país, cria a que falta e recusa um país sem taxa", async () => {
    vi.stubEnv("STRIPE_TAX", "on");
    list([
      { id: "txr_velha", percentage: 20, metadata: { loja_pais: "ES" } },
      { id: "txr_es", percentage: 21, metadata: { loja_pais: "ES" } },
    ]);
    const create = vi
      .spyOn(stripe().taxRates, "create")
      .mockResolvedValue({ id: "txr_nova" } as unknown as Awaited<
        ReturnType<Stripe["taxRates"]["create"]>
      >);
    expect(await foreignTaxRate(db(21), "ES")).toBe("txr_es");
    expect(create).not.toHaveBeenCalled();
    expect(await foreignTaxRate(db(25.5), "FI")).toBe("txr_nova");
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      country: "FI",
      percentage: 25.5,
      inclusive: true,
    });
    await expect(foreignTaxRate(db(null), "ES")).rejects.toThrow("Sem taxa de IVA");
    expect(await foreignTaxRate(db(0), "US")).toBeNull();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("fora da União a página de pagamento não leva IVA nenhum", () => {
    vi.stubEnv("STRIPE_TAX", "on");
    const p = sessionParams(
      asOrder(row({ shipping: { country: "US", postal_code: "10001" }, shipping_cost: 9 })),
      LINES,
      { origin: "https://x.pt", foreignRate: null },
    );
    expect(p).not.toHaveProperty("automatic_tax");
    expect(p.line_items?.some((l) => "tax_rates" in l)).toBe(false);
  });

  it("a taxa vai em todas as linhas, portes incluídos, sem cálculo automático", () => {
    vi.stubEnv("STRIPE_TAX", "on");
    const p = sessionParams(
      asOrder(row({ shipping: { country: "ES", postal_code: "28001" }, shipping_cost: 5 })),
      LINES,
      { origin: "https://x.pt", foreignRate: "txr_es" },
    );
    expect(p).not.toHaveProperty("automatic_tax");
    expect(p.line_items?.map((l) => l.tax_rates)).toEqual([["txr_es"], ["txr_es"]]);
  });
});

describe("applySession", () => {
  it("Multibanco: aguarda, depois paga, e um aviso antigo não volta atrás", async () => {
    const r = row();
    const db = fakeAdmin(r);
    await applySession(db, session({ payment_status: "unpaid" }));
    expect(r["payment_status"]).toBe("processing");
    await applySession(db, session());
    expect(r["payment_status"]).toBe("paid");
    const paidAt = r["paid_at"];
    await applySession(db, session());
    await applySession(db, session({ payment_status: "unpaid" }));
    expect(r["payment_status"]).toBe("paid");
    expect(r["paid_at"]).toBe(paidAt);
  });

  it("marca a falha e ignora uma sessão aberta ou expirada", async () => {
    const r = row({ payment_status: "processing" });
    await applySession(fakeAdmin(r), session({ payment_status: "unpaid" }), true);
    expect(r["payment_status"]).toBe("failed");
    expect(statusFromSession({ status: "expired", payment_status: "unpaid" })).toBeNull();
  });

  it("recusa um valor diferente do da encomenda", async () => {
    const r = row();
    await expect(applySession(fakeAdmin(r), session({ amount_total: 100 }))).rejects.toThrow();
    expect(r["payment_status"]).toBe("unpaid");
  });

  it("aceita o aviso que chega antes de a sessão ficar guardada", async () => {
    const r = row({ stripe_session_id: null });
    await applySession(fakeAdmin(r), session());
    expect(r).toMatchObject({ payment_status: "paid", stripe_session_id: "cs_1" });
  });
});

describe("startPayment", () => {
  const opts = { origin: "https://x.pt" };

  it("cria a sessão com chave de idempotência e guarda-a", async () => {
    const r = row({ stripe_session_id: null });
    const create = vi
      .spyOn(stripe().checkout.sessions, "create")
      .mockResolvedValue({ id: "cs_9", url: "https://checkout.stripe.com/x" } as never);
    expect(await startPayment(fakeAdmin(r), asOrder({ ...r }), LINES, opts)).toEqual({
      url: "https://checkout.stripe.com/x",
    });
    expect(create.mock.calls[0]?.[1]).toEqual({ idempotencyKey: `encomenda-${ORDER}-1` });
    expect(r["stripe_session_id"]).toBe("cs_9");
  });

  it("reaproveita a sessão aberta e nunca cobra uma encomenda paga ou cancelada", async () => {
    const create = vi.spyOn(stripe().checkout.sessions, "create");
    vi.spyOn(stripe().checkout.sessions, "retrieve").mockResolvedValue(
      session({ status: "open", payment_status: "unpaid", url: "https://aberta" }) as never,
    );
    const r = row();
    expect(await startPayment(fakeAdmin(r), asOrder(r), LINES, opts)).toEqual({
      url: "https://aberta",
    });
    expect(
      await startPayment(fakeAdmin(r), asOrder(row({ payment_status: "paid" })), LINES, opts),
    ).toEqual({ url: null, status: "paid" });
    await expect(
      startPayment(fakeAdmin(r), asOrder(row({ status: "cancelled" })), LINES, opts),
    ).rejects.toThrow();
    expect(create).not.toHaveBeenCalled();
  });
});

describe("webhook", () => {
  async function send(type: string, object: Row, secret = SECRET) {
    const payload = JSON.stringify({ id: "evt_1", object: "event", type, data: { object } });
    const signature = await stripe().webhooks.generateTestHeaderStringAsync({ payload, secret });
    return new Request("https://x.pt/api/stripe/webhook", {
      method: "POST",
      body: payload,
      headers: { "stripe-signature": signature },
    });
  }

  it("recusa assinaturas erradas sem tocar na base de dados", async () => {
    const getAdmin = vi.fn();
    const bad = await send("checkout.session.completed", { id: "cs_1" }, "whsec_outro");
    expect(await handleWebhook(bad, getAdmin)).toBe(400);
    expect(
      await handleWebhook(new Request("https://x.pt", { method: "POST", body: "{}" }), getAdmin),
    ).toBe(400);
    expect(getAdmin).not.toHaveBeenCalled();
  });

  it("lê a sessão de novo na Stripe e marca a encomenda como paga", async () => {
    const r = row();
    vi.spyOn(stripe().checkout.sessions, "retrieve").mockResolvedValue(session() as never);
    const req = await send("checkout.session.completed", { id: "cs_1", payment_status: "unpaid" });
    expect(await handleWebhook(req, async () => fakeAdmin(r))).toBe(200);
    expect(r["payment_status"]).toBe("paid");
  });

  it("pede a confirmação da compra só depois de paga e repete o aviso se ela falhar", async () => {
    const r = row();
    const retrieve = vi.spyOn(stripe().checkout.sessions, "retrieve");
    const onPaid = vi.fn(async () => {});
    const hook = async (paid: () => Promise<void>) =>
      handleWebhook(
        await send("checkout.session.completed", { id: "cs_1" }),
        async () => fakeAdmin(r),
        paid,
      );
    retrieve.mockResolvedValue(session({ payment_status: "unpaid" }) as never);
    expect(await hook(onPaid)).toBe(200);
    expect(onPaid).not.toHaveBeenCalled();
    retrieve.mockResolvedValue(session() as never);
    expect(await hook(async () => Promise.reject(new Error("email")))).toBe(500);
    expect(r["payment_status"]).toBe("paid");
    expect(await hook(onPaid)).toBe(200);
    expect(onPaid).toHaveBeenCalledWith(expect.anything(), ORDER);
  });

  it("regista reembolsos e devolve 500 quando a gravação falha, para a Stripe repetir", async () => {
    const r = row({ payment_status: "paid" });
    vi.spyOn(stripe().charges, "retrieve").mockResolvedValue({
      metadata: { order_id: ORDER },
      amount_refunded: 5990,
      refunded: true,
    } as never);
    expect(
      await handleWebhook(await send("charge.refunded", { id: "ch_1" }), async () => fakeAdmin(r)),
    ).toBe(200);
    expect(r["payment_status"]).toBe("refunded");
    const fail = await send("charge.refunded", { id: "ch_1" });
    expect(await handleWebhook(fail, async () => Promise.reject(new Error("x")))).toBe(500);
  });
});
