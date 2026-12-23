import { afterEach, describe, expect, it, vi } from "vitest";
import { runChannelCheck } from "./channel-check";
import { ADAPTERS } from "./suppliers";

type Write = { values: Record<string, unknown>; ids: string[] };

function fakeDb(suppliers: { id: string; name: string; website: string | null }[]) {
  const writes: Write[] = [];
  const query = (data: unknown) => {
    const q: Record<string, unknown> = {};
    for (const k of ["eq", "order", "limit"]) q[k] = () => q;
    q["then"] = (ok: (v: unknown) => void) => ok({ data, error: null });
    return q;
  };
  const db = {
    from: (table: string) => ({
      select: () => query(table === "suppliers" ? suppliers : []),
      update: (values: Record<string, unknown>) => ({
        in: async (_c: string, ids: string[]) => {
          writes.push({ values, ids });
          return { error: null };
        },
      }),
    }),
  };
  return { db: db as never, writes };
}

describe("verificação dos canais", () => {
  afterEach(() => vi.restoreAllMocks());

  it("mantém a ordem e grava os fornecedores com o mesmo resultado num só pedido", async () => {
    for (const a of Object.values(ADAPTERS)) {
      vi.spyOn(a, "configured").mockReturnValue(true);
      vi.spyOn(a, "ping").mockResolvedValue(undefined as never);
    }
    const suppliers = Array.from({ length: 12 }, (_, i) => ({
      id: `s${i}`,
      name: `Fornecedor ${i}`,
      website: null,
    }));
    const { db, writes } = fakeDb(suppliers);
    const out = await runChannelCheck(db, { write: true });
    expect(out.map((c) => c.supplierId)).toEqual(suppliers.map((s) => s.id));
    expect(writes).toHaveLength(1);
    expect(writes[0]!.ids).toHaveLength(12);
  });

  it("sem escrita não altera nada", async () => {
    const { db, writes } = fakeDb([{ id: "s1", name: "Fornecedor", website: null }]);
    await runChannelCheck(db, { write: false });
    expect(writes).toEqual([]);
  });
});
