import { afterEach, beforeEach, vi } from "vitest";
import { ADAPTERS } from "@/server/suppliers";
import {
  mergeStock,
  orderBlockMessage,
  productStockStatus,
  verifyLines,
} from "@/server/supplier-sync";

const saved = [
  { id: "V-M", sku: "A-M", size: "M", color: "Preto", stock: 4, available: true },
  { id: "V-L", sku: "A-L", size: "L", color: "Preto", stock: 2, available: true },
];

describe("sincronização de stock", () => {
  it("variante que desaparece no fornecedor fica esgotada", () => {
    const merged = mergeStock(saved, [{ id: "V-M", sku: null, stock: 0, available: false }]);
    expect(merged.map((v) => [v.id, v.available])).toEqual([
      ["V-M", false],
      ["V-L", false],
    ]);
    expect(productStockStatus(merged)).toBe("out_of_stock");
    expect(productStockStatus(saved)).toBe("in_stock");
    expect(productStockStatus([{ ...saved[0]!, stock: 3 }])).toBe("low_stock");
  });
});

import { syncSupplierStock } from "@/server/supplier-sync";

// Base de dados falsa: devolve as ligações e regista as atualizações.
function fakeDb(links: Record<string, unknown>[]) {
  const updates: { table: string; values: Record<string, unknown>; id: unknown }[] = [];
  const requests: string[] = [];
  const query = { not: () => query, order: () => query, limit: () => query, in: () => query, then: (ok: (v: unknown) => void) => ok({ data: links, error: null }) };
  const db = {
    from: (table: string) => ({
      select: () => query,
      update: (values: Record<string, unknown>) => ({
        eq: async (_c: string, id: unknown) => {
          requests.push(table);
          updates.push({ table, values, id });
          return { error: null };
        },
        in: async (_c: string, ids: unknown[]) => {
          requests.push(table);
          for (const id of ids) updates.push({ table, values, id });
          return { error: null };
        },
      }),
    }),
  };
  return { db: db as never, updates, requests };
}

describe("produto retirado pelo fornecedor", () => {
  it("sai da loja, fica marcado e não impede a sincronização dos outros", async () => {
    vi.spyOn(ADAPTERS.aliexpress, "configured").mockReturnValue(true);
    vi.spyOn(ADAPTERS.aliexpress, "fetchStock").mockResolvedValue([
      { externalId: "GONE", variants: [], gone: true },
      { externalId: "OK", variants: [{ id: "V-M", sku: null, stock: 9, available: true }] },
      { externalId: "ERR", variants: [], error: "AliExpress: timeout" },
    ]);
    const link = (id: string, ext: string, title: string, status = "in_stock") => ({
      id,
      product_id: `p-${id}`,
      external_product_id: ext,
      external_variants: saved,
      availability_status: status,
      suppliers: { provider_key: "aliexpress" },
      products: { title },
    });
    const { db, updates } = fakeDb([link("1", "GONE", "Camisola com bordados"), link("2", "OK", "Mocassins"), link("3", "ERR", "Cinto")]);
    const s = await syncSupplierStock(db);

    const prod = (id: string) => updates.find((u) => u.table === "products" && u.id === id)?.values;
    expect(prod("p-1")).toEqual({ stock_status: "out_of_stock", published: false });
    expect(updates.find((u) => u.table === "product_supplier_links" && u.id === "1")?.values).toMatchObject({ availability_status: "discontinued" });
    expect(prod("p-2")).toEqual({ stock_status: "in_stock" });
    expect(prod("p-3")).toBeUndefined(); // falha pontual: stock anterior mantém-se
    expect(s.checked).toBe(2);
    expect(s.errors.map((e) => e.message).join(" | ")).toMatch(/Camisola com bordados.*retirado da loja.*\| Cinto: AliExpress: timeout/);
    vi.restoreAllMocks();
  });

  it("não repete o aviso e avisa quando volta a estar à venda (sem republicar)", async () => {
    vi.spyOn(ADAPTERS.aliexpress, "configured").mockReturnValue(true);
    vi.spyOn(ADAPTERS.aliexpress, "fetchStock").mockResolvedValue([
      { externalId: "A", variants: [], gone: true },
      { externalId: "B", variants: [{ id: "V-M", sku: null, stock: 9, available: true }] },
    ]);
    const base = { external_variants: saved, suppliers: { provider_key: "aliexpress" } };
    const { db, updates } = fakeDb([
      { ...base, id: "1", product_id: "p-1", external_product_id: "A", availability_status: "discontinued", products: { title: "Já retirado" } },
      { ...base, id: "2", product_id: "p-2", external_product_id: "B", availability_status: "discontinued", products: { title: "Voltou" } },
    ]);
    const s = await syncSupplierStock(db);
    expect(s.errors.map((e) => e.message)).toEqual(["«Voltou» voltou a estar à venda no fornecedor; continua fora da loja até o publicar"]);
    expect(updates.find((u) => u.table === "products" && u.id === "p-2")?.values).toEqual({ stock_status: "in_stock" });
    vi.restoreAllMocks();
  });

  it("o número de escritas não cresce com o número de produtos", async () => {
    vi.spyOn(ADAPTERS.aliexpress, "configured").mockReturnValue(true);
    const ids = Array.from({ length: 60 }, (_, i) => String(i));
    const stock = (n: number) => [{ id: "V-M", sku: null, size: "M", color: null, stock: n, available: true }];
    vi.spyOn(ADAPTERS.aliexpress, "fetchStock").mockResolvedValue(
      ids.map((id) => ({ externalId: `E${id}`, variants: [{ id: "V-M", sku: null, stock: id === "7" ? 8 : 9, available: true }] })),
    );
    const { db, updates, requests } = fakeDb(
      ids.map((id) => ({
        id,
        product_id: `p-${id}`,
        external_product_id: `E${id}`,
        external_variants: stock(9),
        availability_status: "in_stock",
        suppliers: { provider_key: "aliexpress" },
        products: { title: id },
      })),
    );
    const s = await syncSupplierStock(db);
    expect(s.checked).toBe(60);
    // 3 grupos de 20: ligações iguais + produtos em cada um, 1 com stock novo + fornecedor
    expect(requests).toHaveLength(8);
    expect(updates.filter((u) => u.table === "products")).toHaveLength(60);
    const withVariants = updates.filter((u) => u.table === "product_supplier_links" && "external_variants" in u.values);
    expect(withVariants.map((u) => u.id)).toEqual(["7"]);
    expect(withVariants[0]!.values["external_variants"]).toEqual(stock(8));
    vi.restoreAllMocks();
  });
});

describe("sincronização fiável", () => {
  const link = (id: string) => ({
    id,
    product_id: `p-${id}`,
    external_product_id: `E${id}`,
    external_variants: saved,
    availability_status: "in_stock",
    suppliers: { provider_key: "aliexpress" },
    products: { title: `Artigo ${id}` },
  });
  const ok = (id: string) => ({
    externalId: `E${id}`,
    variants: [{ id: "V-M", sku: null, stock: 9, available: true }],
  });
  const supplierError = (updates: { table: string; values: Record<string, unknown> }[]) =>
    updates.filter((u) => u.table === "suppliers").at(-1)?.values;
  beforeEach(() => {
    vi.spyOn(ADAPTERS.aliexpress, "configured").mockReturnValue(true);
  });
  afterEach(() => vi.restoreAllMocks());

  it("tenta de novo os que falharam", async () => {
    const fetchStock = vi
      .spyOn(ADAPTERS.aliexpress, "fetchStock")
      .mockResolvedValueOnce([ok("1"), { externalId: "E2", variants: [], error: "limite" }])
      .mockResolvedValueOnce([ok("2")]);
    const { db, updates } = fakeDb([link("1"), link("2")]);
    const s = await syncSupplierStock(db);
    expect(fetchStock.mock.calls.map((c) => c[0])).toEqual([["E1", "E2"], ["E2"]]);
    expect(s).toMatchObject({ checked: 2, failed: 0, skipped: 0, errors: [] });
    expect(supplierError(updates)).toMatchObject({ last_sync_error: null });
  });

  it("um artigo sem resposta ou sem variantes não conta como verificado nem fica esgotado", async () => {
    vi.spyOn(ADAPTERS.aliexpress, "fetchStock").mockResolvedValue([
      ok("1"),
      { externalId: "E2", variants: [] },
    ]);
    const { db, updates } = fakeDb([link("1"), link("2"), link("3")]);
    const s = await syncSupplierStock(db);
    expect(s).toMatchObject({ checked: 1, failed: 2 });
    for (const id of ["2", "3"]) {
      expect(updates.some((u) => u.table === "products" && u.id === `p-${id}`)).toBe(false);
      const l = updates.find((u) => u.table === "product_supplier_links" && u.id === id)!;
      expect(l.values).not.toHaveProperty("last_checked_at");
      expect(l.values["last_error"]).toBeTruthy();
    }
    expect(String(supplierError(updates)?.["last_sync_error"])).toContain("2 de 3");
  });

  it("uma interrupção a meio não perde o que já foi verificado", async () => {
    const ids = Array.from({ length: 45 }, (_, i) => String(i));
    vi.spyOn(ADAPTERS.aliexpress, "fetchStock")
      .mockImplementationOnce(async (e) => e.map((x) => ok(x.slice(1))))
      .mockRejectedValueOnce(new Error("autorização expirada"));
    const { db, updates } = fakeDb(ids.map(link));
    const s = await syncSupplierStock(db);
    expect(s).toMatchObject({ checked: 20, skipped: 25 });
    expect(updates.filter((u) => u.table === "products")).toHaveLength(20);
    expect(supplierError(updates)).toMatchObject({ last_sync_error: "autorização expirada" });
  });

  it("sem tempo, avisa quantos ficaram por verificar", async () => {
    const fetchStock = vi.spyOn(ADAPTERS.aliexpress, "fetchStock");
    const { db } = fakeDb([link("1"), link("2")]);
    const s = await syncSupplierStock(db, undefined, -1);
    expect(fetchStock).not.toHaveBeenCalled();
    expect(s).toMatchObject({ checked: 0, skipped: 2 });
  });

  it("uma falha a gravar é um erro, não um sucesso", async () => {
    vi.spyOn(ADAPTERS.aliexpress, "fetchStock").mockResolvedValue([ok("1")]);
    const { db } = fakeDb([link("1")]);
    const from = (db as { from: (t: string) => Record<string, unknown> }).from;
    const broken = {
      from: (t: string) => ({
        ...from(t),
        ...(t === "products"
          ? { update: () => ({ in: async () => ({ error: { message: "sem permissão" } }) }) }
          : {}),
      }),
    };
    const s = await syncSupplierStock(broken as never);
    expect(s).toMatchObject({ checked: 0, skipped: 1 });
    expect(s.errors[0]!.message).toContain("sem permissão");
  });
});

describe("verificação antes da encomenda", () => {
  const product = {
    id: "p-1",
    title: "Polo",
    published: true,
    stock_status: "in_stock",
    size_options: ["M", "L"],
    color_options: ["Preto", "Bege"],
  };
  const variants = [
    { id: "BM", sku: null, size: "M", color: "Black", stock: 5, available: true },
    { id: "BL", sku: null, size: "L", color: "Black", stock: 5, available: true },
    { id: "GM", sku: null, size: "M", color: "PSM85-Beige", stock: 5, available: true },
  ];
  const live = (stock: Record<string, number>) =>
    Object.entries(stock).map(([id, n]) => ({ id, sku: null, stock: n, available: n > 0 }));

  function setup(p: object = {}, links = true) {
    const rows: Record<string, unknown[]> = {
      products: [{ ...product, ...p }],
      product_supplier_links: links
        ? [
            {
              id: "l-1",
              product_id: "p-1",
              external_product_id: "E1",
              external_variants: variants,
              availability_status: "in_stock",
              suppliers: { provider_key: "aliexpress" },
              products: { title: "Polo" },
            },
          ]
        : [],
    };
    const writes: { table: string; values: Record<string, unknown> }[] = [];
    const db = {
      from: (table: string) => {
        const q = {
          select: () => q,
          not: () => q,
          in: () => q,
          then: (done: (v: unknown) => void) => done({ data: rows[table], error: null }),
          update: (values: Record<string, unknown>) => ({
            in: async () => {
              writes.push({ table, values });
              return { error: null };
            },
          }),
        };
        return q;
      },
    };
    return { db: db as never, writes };
  }
  const check = async (
    db: never,
    line: { size?: string; color?: string; quantity?: number },
    timeoutMs?: number,
  ) =>
    (
      await verifyLines(db, [{ product_id: "p-1", quantity: 1, ...line }], {
        requirePublished: true,
        ...(timeoutMs ? { timeoutMs } : {}),
      })
    )[0]!;
  const answer = (r: object) =>
    vi
      .spyOn(ADAPTERS.aliexpress, "fetchStock")
      .mockResolvedValue([{ externalId: "E1", variants: [], ...r }]);

  beforeEach(() => {
    vi.spyOn(ADAPTERS.aliexpress, "configured").mockReturnValue(true);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it("confirma a combinação de cor e tamanho, não só o tamanho", async () => {
    answer({ variants: live({ BM: 0, BL: 5, GM: 5 }) });
    const { db, writes } = setup();
    expect((await check(db, { size: "M", color: "Preto" })).state).toBe("sold_out");
    expect((await check(db, { size: "M", color: "Bege" })).state).toBe("ok");
    expect((await check(db, { size: "L", color: "Preto" })).state).toBe("ok");
    expect((await check(db, { size: "L", color: "Bege" })).state).toBe("missing");
    // A resposta fica gravada: a loja também se atualiza.
    expect(writes.some((w) => w.table === "product_supplier_links")).toBe(true);
  });

  it("confirma a quantidade, somando linhas repetidas", async () => {
    answer({ variants: live({ BM: 3, BL: 0, GM: 0 }) });
    const { db } = setup();
    const line = { product_id: "p-1", size: "M", color: "Preto", quantity: 2 };
    expect((await check(db, { ...line, quantity: 3 })).state).toBe("ok");
    const both = await verifyLines(db, [line, line]);
    expect(both.map((c) => [c.state, c.available])).toEqual([
      ["insufficient", 3],
      ["insufficient", 3],
    ]);
    expect(orderBlockMessage(both)).toContain("só tem 3 unidades disponíveis");
  });

  it("sem resposta do fornecedor, não confirma", async () => {
    const { db } = setup();
    const line = { size: "M", color: "Preto" };
    answer({ error: "limite de pedidos" });
    expect((await check(db, line)).state).toBe("unverified");
    vi.spyOn(ADAPTERS.aliexpress, "fetchStock").mockRejectedValue(new Error("em baixo"));
    expect((await check(db, line)).state).toBe("unverified");
    vi.spyOn(ADAPTERS.aliexpress, "fetchStock").mockReturnValue(new Promise(() => undefined));
    const slow = await check(db, line, 20);
    expect(slow.state).toBe("unverified");
    expect(orderBlockMessage([slow])).toMatch(/Não conseguimos confirmar.*Tente de novo/);
    vi.spyOn(ADAPTERS.aliexpress, "configured").mockReturnValue(false);
    expect((await check(db, line)).state).toBe("unverified");
  });

  it("artigo retirado, despublicado, opção inventada ou por escolher não passam", async () => {
    answer({ gone: true });
    const { db, writes } = setup();
    expect((await check(db, { size: "M", color: "Preto" })).state).toBe("missing");
    expect(writes).toContainEqual({
      table: "products",
      values: { stock_status: "out_of_stock", published: false },
    });
    answer({ variants: live({ BM: 5, BL: 5, GM: 5 }) });
    expect((await check(db, { size: "XS", color: "Preto" })).state).toBe("missing");
    expect((await check(db, { size: "M", color: "Roxo" })).state).toBe("missing");
    expect((await check(db, { size: "M" })).state).toBe("choose");
    expect((await check(db, { color: "Preto" })).state).toBe("choose");
    const off = setup({ published: false });
    expect((await check(off.db, { size: "M", color: "Preto" })).state).toBe("missing");
  });

  it("stock próprio: vale o estado do painel, e por confirmar não chega", async () => {
    const line = { size: "M", color: "Preto" };
    expect((await check(setup({}, false).db, line)).state).toBe("ok");
    expect((await check(setup({ stock_status: "unknown" }, false).db, line)).state).toBe(
      "unverified",
    );
    expect((await check(setup({ stock_status: "out_of_stock" }, false).db, line)).state).toBe(
      "sold_out",
    );
  });
});
