import { afterEach, describe, expect, it, vi } from "vitest";

const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

type Write = {
  op: string;
  values?: Record<string, unknown> | Record<string, unknown>[] | undefined;
  filters: [string, ...unknown[]][];
};

// Base de dados falsa: regista cada escrita em ad_channels com os filtros aplicados.
function fakeDb(existing: { id: string; external_account_id: string }[] = []) {
  const writes: Write[] = [];
  const chain = (result: unknown, w?: Write) => {
    const c: Record<string, unknown> = {};
    for (const k of ["select", "eq", "not", "in"])
      c[k] = (...args: unknown[]) => {
        w?.filters.push([k, ...args]);
        return c;
      };
    c["then"] = (r: (v: unknown) => unknown) => Promise.resolve(result).then(r);
    return c;
  };
  const write = (op: string, values?: Write["values"]) => {
    const w: Write = { op, values, filters: [] };
    writes.push(w);
    return chain({ error: null }, w);
  };
  const db = {
    from: () => ({
      select: () => chain({ data: existing, error: null }),
      insert: (v: Record<string, unknown>[]) => write("insert", v),
      upsert: (v: Record<string, unknown>[]) => write("upsert", v),
      update: (v: Record<string, unknown>) => write("update", v),
      delete: () => write("delete"),
    }),
  };
  return { db: db as never, writes };
}

const META_ROWS: [string, ...unknown[]][] = [
  ["eq", "platform", "Meta"],
  ["not", "external_account_id", "is", null],
];

function metaApi(currency = "EUR") {
  const auth: (string | null)[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    auth.push(new Headers(init?.headers).get("Authorization"));
    if (url.includes("/act_123?fields=currency")) return json({ currency });
    if (url.includes("/act_123/campaigns"))
      return json({
        data: [
          { id: "c1", name: "Natal", effective_status: "ACTIVE" },
          { id: "c2", name: "Antiga", effective_status: "ARCHIVED" },
        ],
      });
    if (url.includes("/act_123/insights"))
      return json({
        data: [
          {
            campaign_id: "c1",
            campaign_name: "Natal",
            spend: "12.50",
            impressions: "1000",
            clicks: "40",
            actions: [
              { action_type: "omni_purchase", value: "2" },
              { action_type: "purchase", value: "2" },
            ],
            action_values: [{ action_type: "omni_purchase", value: "180.00" }],
          },
        ],
      });
    return json({}, 404);
  });
  return auth;
}

describe("Meta Ads", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("sem variáveis não chama a Meta e tira o estado ligado às linhas Meta", async () => {
    vi.stubEnv("META_AD_ACCOUNT_ID", "");
    vi.stubEnv("META_ADS_TOKEN", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const { syncMetaAds } = await import("./meta-ads");
    const { db, writes } = fakeDb();
    expect(await syncMetaAds(db)).toEqual({
      configured: false,
      env: ["META_AD_ACCOUNT_ID", "META_ADS_TOKEN"],
    });
    expect(f).not.toHaveBeenCalled();
    expect(writes).toEqual([
      { op: "update", values: { last_sync_status: "not_configured" }, filters: META_ROWS },
    ]);
  });

  it("insere campanhas novas com gasto e compras e marca como ligada", async () => {
    vi.stubEnv("META_AD_ACCOUNT_ID", "123");
    vi.stubEnv("META_ADS_TOKEN", "tok");
    const auth = metaApi();
    const { syncMetaAds } = await import("./meta-ads");
    const { db, writes } = fakeDb();
    const r = await syncMetaAds(db);
    expect(r).toEqual({ configured: true, ok: true, campaigns: 1, spend: 12.5 });
    expect(auth.every((a) => a === "Bearer tok")).toBe(true);
    expect(writes).toHaveLength(1);
    expect(writes[0]!.op).toBe("insert");
    expect(writes[0]!.values).toHaveLength(1);
    expect((writes[0]!.values as Record<string, unknown>[])[0]).toMatchObject({
      name: "Natal",
      platform: "Meta",
      status: "Ativo",
      external_account_id: "c1",
      spend: 12.5,
      impressions: 1000,
      clicks: 40,
      conversions: 2,
      revenue: 180,
      last_sync_status: "connected",
    });
  });

  it("atualiza a campanha já gravada, zera as antigas e apaga a linha da conta vazia", async () => {
    vi.stubEnv("META_AD_ACCOUNT_ID", "act_123");
    vi.stubEnv("META_ADS_TOKEN", "tok");
    metaApi();
    const { syncMetaAds } = await import("./meta-ads");
    const { db, writes } = fakeDb([
      { id: "r1", external_account_id: "c1" },
      { id: "r9", external_account_id: "c9" },
      { id: "ra", external_account_id: "act_123" },
    ]);
    await syncMetaAds(db);
    expect(writes.map((w) => w.op)).toEqual(["upsert", "update", "delete"]);
    expect(writes[0]!.values).toMatchObject([{ id: "r1", external_account_id: "c1" }]);
    expect(writes[1]!.filters).toEqual([["in", "external_account_id", ["c9"]]]);
    expect(writes[1]!.values).toMatchObject({ spend: 0, status: "Pausado" });
    expect(writes[2]!.filters).toEqual([["eq", "id", "ra"]]);
  });

  it("recusa contas noutra moeda", async () => {
    vi.stubEnv("META_AD_ACCOUNT_ID", "123");
    vi.stubEnv("META_ADS_TOKEN", "tok");
    metaApi("USD");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { syncMetaAds } = await import("./meta-ads");
    const { db, writes } = fakeDb();
    const r = await syncMetaAds(db);
    expect(r).toMatchObject({ configured: true, ok: false });
    expect(writes.map((w) => w.op)).toEqual(["update"]);
  });

  it("token inválido marca só as linhas Meta sincronizadas com erro", async () => {
    vi.stubEnv("META_AD_ACCOUNT_ID", "act_123");
    vi.stubEnv("META_ADS_TOKEN", "tok");
    vi.stubGlobal("fetch", async () =>
      json({ error: { message: "Invalid OAuth access token" } }, 400),
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { syncMetaAds } = await import("./meta-ads");
    const { db, writes } = fakeDb([{ id: "r1", external_account_id: "c1" }]);
    const r = await syncMetaAds(db);
    expect(r).toMatchObject({ configured: true, ok: false });
    expect(writes).toHaveLength(1);
    expect(writes[0]!.values).toMatchObject({ last_sync_status: "error" });
    expect(writes[0]!.filters).toEqual(META_ROWS);
  });
});
