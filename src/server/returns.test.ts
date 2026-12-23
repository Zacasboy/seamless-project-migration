import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  fileType,
  receiptEmail,
  refundValue,
  remainingUnits,
  returnOptions,
  returnSchema,
  returnUpdateSchema,
} from "@/lib/returns";
import { createReturn, createUploads } from "./returns";

const ORDER = "0b7c1c52-6a0e-4c55-9b0b-0d4b0f6f1a11";
const ITEM = "1b7c1c52-6a0e-4c55-9b0b-0d4b0f6f1a11";
const ID = "2b7c1c52-6a0e-4c55-9b0b-0d4b0f6f1a11";
type Row = Record<string, unknown>;

/** Base de dados e ficheiros em memória, só com o que estas funções usam. */
function fakeDb(order: Row, stored: string[] = []) {
  const requests: Row[] = [];
  const from = (table: string) => {
    const rows = table === "orders" ? [order] : requests;
    const filters: [string, unknown][] = [];
    let patch: Row | null = null;
    const hits = () => {
      const h = rows.filter((r) => filters.every(([k, v]) => r[k] === v));
      if (patch) h.forEach((r) => Object.assign(r, patch));
      return h;
    };
    const q = {
      select: () => q,
      insert: (r: Row) => {
        const row = { status: "open", created_at: "2026-12-23T23:30:00Z", ...r };
        requests.push(row);
        filters.push(["id", r["id"]]);
        return q;
      },
      update: (p: Row) => ((patch = p), q),
      eq: (k: string, v: unknown) => (filters.push([k, v]), q),
      maybeSingle: async () => ({ data: hits()[0] ?? null, error: null }),
      single: async () => ({ data: hits()[0], error: null }),
      then: (ok: (r: unknown) => unknown) =>
        Promise.resolve({ data: hits(), error: null }).then(ok),
    };
    return q;
  };
  const storage = {
    from: () => ({
      list: async () => ({ data: stored.map((name) => ({ name })), error: null }),
      createSignedUploadUrl: async (path: string) => ({ data: { path, token: "t" }, error: null }),
    }),
  };
  return { db: { from, storage } as unknown as SupabaseClient<Database>, requests };
}

const order = (over: Row = {}): Row => ({
  id: ORDER,
  user_id: "u1",
  status: "delivered",
  payment_status: "paid",
  delivered_at: new Date().toISOString(),
  order_items: [{ id: ITEM, title: "Camisa", quantity: 2, unit_price: 20, size: "M", color: null }],
  ...over,
});
const input = (over: Row = {}) =>
  returnSchema.parse({
    id: ID,
    orderId: ORDER,
    kind: "withdrawal",
    name: "Maria Silva",
    items: [{ id: ITEM, quantity: 1 }],
    ...over,
  });
const mailer = (send = vi.fn(async () => {})) => ({
  configured: true,
  siteUrl: "https://pallessiani.pt",
  send,
});
const user = { id: "u1", email: "maria@example.com" };

afterEach(() => vi.restoreAllMocks());

describe("Regras das devoluções", () => {
  it("desistir não pede motivo nem vídeo", () => {
    expect(input()).toMatchObject({ kind: "withdrawal", evidence: [], description: "" });
  });

  it("defeito ou artigo errado pede vídeo, ou a indicação de que não existe", () => {
    const problem = { ...input(), kind: "defective", description: "Veio com um rasgão" };
    expect(returnSchema.safeParse(problem).success).toBe(false);
    expect(returnSchema.safeParse({ ...problem, evidence: ["a/b.jpg"] }).success).toBe(false);
    expect(returnSchema.safeParse({ ...problem, evidence: ["a/b.mp4"] }).success).toBe(true);
    expect(returnSchema.safeParse({ ...problem, noVideo: true }).success).toBe(true);
  });

  it("aceita desistir desde o pagamento até ao fim do prazo", () => {
    const at = Date.parse("2026-12-01T12:00:00Z");
    const o = { status: "delivered", payment_status: "paid", delivered_at: "2026-12-01T12:00:00Z" };
    const DAY = 86_400_000;
    expect(returnOptions(o, at + 14 * DAY)).toEqual({ withdrawal: true, problem: true });
    expect(returnOptions(o, at + 18 * DAY)).toEqual({ withdrawal: false, problem: true });
    expect(returnOptions({ ...o, status: "pending", delivered_at: null })).toEqual({
      withdrawal: true,
      problem: false,
    });
    for (const off of [
      { status: "pending", payment_status: "unpaid" },
      { status: "cancelled", payment_status: "paid" },
      { status: "delivered", payment_status: "refunded" },
    ])
      expect(returnOptions({ delivered_at: null, ...off })).toEqual({
        withdrawal: false,
        problem: false,
      });
  });

  it("conta as unidades já pedidas, exceto as recusadas e as substituídas", () => {
    const items = [{ order_item_id: ITEM, quantity: 1 }];
    const line = [{ id: ITEM, quantity: 2 }];
    expect(remainingUnits(line, [{ status: "open", items }])[ITEM]).toBe(1);
    expect(remainingUnits(line, [{ status: "rejected", items }])[ITEM]).toBe(2);
  });

  it("devolve os portes só com a encomenda completa", () => {
    const one = { order_item_id: ITEM, title: "", size: null, color: null, unit_price: 20 };
    const o = { shipping_cost: 2.99, order_items: [{ quantity: 2 }] };
    expect(refundValue([{ ...one, quantity: 1 }], o)).toEqual({ value: 20, withShipping: false });
    expect(refundValue([{ ...one, quantity: 2 }], o)).toEqual({ value: 42.99, withShipping: true });
  });

  it("reconhece o formato pela extensão e recusa os outros", () => {
    expect(fileType({ name: "IMG_1.MOV", type: "" })).toBe("video/quicktime");
    expect(fileType({ name: "a.html", type: "text/html" })).toBe("");
  });

  it("recusar um pedido exige uma explicação", () => {
    const r = { id: ID, status: "rejected", reply: " ", notify: true };
    expect(returnUpdateSchema.safeParse(r).success).toBe(false);
    expect(returnUpdateSchema.safeParse({ ...r, reply: "Fora do prazo" }).success).toBe(true);
  });
});

describe("Registar um pedido", () => {
  it("guarda, confirma ao cliente e avisa a loja", async () => {
    const { db, requests } = fakeDb(order());
    const m = mailer();
    expect(await createReturn(db, user, input(), m)).toMatchObject({ emailed: true });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ kind: "withdrawal", no_video: false, evidence: [] });
    expect(requests[0]!["receipt_email_at"]).toBeTruthy();
    const to = m.send.mock.calls.map((c) => (c as unknown as [{ to: string }])[0].to);
    expect(to).toEqual(["maria@example.com", "contacto.pallessiani@gmail.com"]);
  });

  it("repetir o envio não cria outro pedido nem outro email", async () => {
    const { db, requests } = fakeDb(order());
    const m = mailer();
    await createReturn(db, user, input(), m);
    expect(await createReturn(db, user, input(), m)).toMatchObject({ emailed: true });
    expect(requests).toHaveLength(1);
    expect(m.send).toHaveBeenCalledTimes(2);
  });

  it("recusa encomendas de outra pessoa, artigos a mais e ficheiros que não chegaram", async () => {
    const { db } = fakeDb(order());
    await expect(createReturn(db, { ...user, id: "u2" }, input(), mailer())).rejects.toThrow(
      "não encontrada",
    );
    await expect(
      createReturn(db, user, input({ items: [{ id: ITEM, quantity: 3 }] }), mailer()),
    ).rejects.toThrow("Já existe um pedido");
    const problem = { kind: "defective", description: "Veio com um rasgão" };
    await expect(
      createReturn(db, user, input({ ...problem, evidence: ["outra/x.mp4"] }), mailer()),
    ).rejects.toThrow("não chegou");
  });

  it("se o email falhar, o pedido fica registado e por confirmar", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { db, requests } = fakeDb(order());
    const r = await createReturn(
      db,
      user,
      input(),
      mailer(vi.fn(async () => Promise.reject(new Error("recusado")))),
    );
    expect(r.emailed).toBe(false);
    expect(requests).toHaveLength(1);
    expect(requests[0]!["receipt_email_at"]).toBeUndefined();
  });

  it("limita os ficheiros guardados por encomenda", async () => {
    const files = [{ type: "video/mp4", size: 1000 }];
    const ok = await createUploads(fakeDb(order()).db, "u1", { orderId: ORDER, files });
    expect(ok[0]!.path).toMatch(new RegExp(`^${ORDER}/[0-9a-f-]{36}\\.mp4$`));
    const full = fakeDb(
      order(),
      Array.from({ length: 15 }, (_, i) => `${i}.jpg`),
    );
    await expect(createUploads(full.db, "u1", { orderId: ORDER, files })).rejects.toThrow(
      "demasiados ficheiros",
    );
  });
});

describe("Aviso de receção", () => {
  const mail = {
    id: ID,
    order_id: ORDER,
    kind: "withdrawal" as const,
    customer_name: "Maria <b>",
    items: [
      {
        order_item_id: ITEM,
        title: "Camisa",
        size: "M",
        color: null,
        quantity: 1,
        unit_price: 20,
      },
    ],
    description: null,
    created_at: "2026-12-23T23:30:00Z",
  };
  it("leva o conteúdo, a data e a hora, e escapa o HTML", () => {
    const m = receiptEmail(mail, { status: "delivered" }, "https://pallessiani.pt");
    for (const part of [
      "23 de dezembro de 2026",
      "23:30",
      "0B7C1C52",
      "1 × Camisa (M)",
      "Alcobaça",
    ])
      expect(m.text).toContain(part);
    expect(m.html).not.toContain("<b>");
  });
  it("no defeito, o cliente não paga o envio", () => {
    const m = receiptEmail({ ...mail, kind: "defective" }, { status: "delivered" }, "");
    expect(m.text).toContain("Não paga o envio");
  });
});
