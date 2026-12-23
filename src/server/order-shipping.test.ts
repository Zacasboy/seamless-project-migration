import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { orderUpdateSchema } from "@/lib/tracking";
import { smtpOptions } from "./email";
import { updateOrder } from "./order-shipping";

type Row = Record<string, unknown>;

/** Base de dados mínima em memória, com os filtros que a função usa. */
function fakeDb(order: Row, email: string | null = "maria@example.com") {
  const tables: Record<string, Row> = { orders: order, profiles: { id: order["user_id"], email } };
  const from = (table: string) => {
    const filters: [string, unknown][] = [];
    let patch: Row | null = null;
    const run = () => {
      const row = tables[table]!;
      const hit = filters.every(([k, v]) => row[k] === v);
      const snapshot = hit ? { ...row } : null;
      if (hit && patch) Object.assign(row, patch);
      return snapshot;
    };
    const q = {
      select: () => q,
      update: (p: Row) => ((patch = p), q),
      eq: (k: string, v: unknown) => (filters.push([k, v]), q),
      is: (k: string, v: unknown) => (filters.push([k, v]), q),
      maybeSingle: async () => ({ data: run(), error: null }),
      then: (ok: (r: unknown) => unknown) => {
        const r = run();
        return Promise.resolve({ data: r ? [r] : [], error: null }).then(ok);
      },
    };
    return q;
  };
  return { from } as unknown as SupabaseClient<Database>;
}

const ID = "0b7c1c52-6a0e-4c55-9b0b-0d4b0f6f1a11";
const newOrder = (): Row => ({
  id: ID,
  user_id: "u1",
  status: "confirmed",
  shipping: { name: "Maria Silva", address: "Rua A 1", postal_code: "1000-001", city: "Lisboa" },
  shipped_at: null,
  shipped_email_at: null,
  order_items: [{ title: "Camisa", quantity: 1, size: "M", color: null }],
});
const input = (over: Row = {}) =>
  orderUpdateSchema.parse({
    orderId: ID,
    status: "shipped",
    admin_notes: "",
    carrier: "CTT",
    tracking_number: "RR123456789PT",
    tracking_url: "",
    notify: true,
    ...over,
  });
const mailer = (send = vi.fn(async () => {}), configured = true) => ({
  configured,
  siteUrl: "https://pallessiani.pt",
  send,
});

afterEach(() => vi.restoreAllMocks());

describe("Guardar o envio de uma encomenda", () => {
  it("guarda o seguimento e envia um email", async () => {
    const order = newOrder();
    const m = mailer();
    expect(await updateOrder(fakeDb(order), input(), m)).toEqual({ email: "sent" });
    expect(order).toMatchObject({
      status: "shipped",
      carrier: "CTT",
      tracking_number: "RR123456789PT",
    });
    expect(order["shipped_at"]).toBeTruthy();
    expect(order["shipped_email_at"]).toBeTruthy();
    expect(m.send).toHaveBeenCalledTimes(1);
    expect(m.send).toHaveBeenCalledWith(expect.objectContaining({ to: "maria@example.com" }));
  });

  it("dois pedidos ao mesmo tempo dão um só email", async () => {
    const db = fakeDb(newOrder());
    const m = mailer();
    const r = await Promise.all([updateOrder(db, input(), m), updateOrder(db, input(), m)]);
    expect(r.map((x) => x.email).sort()).toEqual(["sent", "skipped"]);
    expect(m.send).toHaveBeenCalledTimes(1);
  });

  it("não envia noutros estados nem quando não é pedido", async () => {
    const m = mailer();
    await updateOrder(fakeDb(newOrder()), input({ status: "delivered" }), m);
    await updateOrder(fakeDb(newOrder()), input({ notify: false }), m);
    expect(m.send).not.toHaveBeenCalled();
  });

  it("se o envio falhar, a encomenda fica guardada e o email por enviar", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const order = newOrder();
    const m = mailer(vi.fn(async () => Promise.reject(new Error("recusado"))));
    expect(await updateOrder(fakeDb(order), input(), m)).toEqual({ email: "failed" });
    expect(order).toMatchObject({ status: "shipped", shipped_email_at: null });
  });

  it("sem configuração ou sem morada de email guarda na mesma e avisa", async () => {
    const order = newOrder();
    const off = mailer(undefined, false);
    expect(await updateOrder(fakeDb(order), input(), off)).toEqual({ email: "not_configured" });
    expect(order["tracking_number"]).toBe("RR123456789PT");
    expect(order["shipped_email_at"]).toBeNull();
    expect(await updateOrder(fakeDb(newOrder(), null), input(), mailer())).toEqual({
      email: "no_address",
    });
  });
});

describe("Configuração do email", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("usa o Gmail da loja e aceita a palavra-passe com espaços", () => {
    vi.stubEnv("SMTP_PASSWORD", "abcd efgh ijkl mnop");
    expect(smtpOptions()).toMatchObject({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: "contacto.pallessiani@gmail.com", pass: "abcdefghijklmnop" },
    });
  });
});
