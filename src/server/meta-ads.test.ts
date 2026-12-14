import { afterEach, describe, expect, it, vi } from "vitest";

const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

// Base de dados falsa: regista as escritas em ad_channels.
function fakeDb(existing: { id: string; external_account_id: string }[] = []) {
  const writes: { op: string; values: Record<string, unknown>; filter?: unknown }[] = [];
  const chain = (result: unknown) => {
    const c: Record<string, unknown> = {};
    for (const k of ["select", "eq", "not", "in"]) c[k] = () => c;
    c["then"] = (r: (v: unknown) => unknown) => Promise.resolve(result).then(r);
    return c;
  };
  const db = {
    from: () => ({
      select: () => chain({ data: existing, error: null }),
      insert: (values: Record<string, unknown>) => {
        writes.push({ op: "insert", values });
        return chain({ error: null });
      },
      update: (values: Record<string, unknown>) => {
        writes.push({ op: "update", values });
        return chain({ error: null });
      },
    }),
  };
  return { db: db as never, writes };
}

describe("Meta Ads", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("sem variáveis não chama a Meta nem escreve", async () => {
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
    expect(writes).toHaveLength(0);
  });

  it("grava campanhas com gasto e compras e marca como ligada", async () => {
    vi.stubEnv("META_AD_ACCOUNT_ID", "123");
    vi.stubEnv("META_ADS_TOKEN", "tok");
    const auth: (string | null)[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      auth.push(new Headers(init?.headers).get("Authorization"));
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
    const { syncMetaAds } = await import("./meta-ads");
    const { db, writes } = fakeDb();
    const r = await syncMetaAds(db);
    expect(r).toEqual({ configured: true, ok: true, campaigns: 1, spend: 12.5 });
    expect(auth.every((a) => a === "Bearer tok")).toBe(true);
    expect(writes).toHaveLength(1);
    expect(writes[0]!.values).toMatchObject({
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

  it("token inválido marca as linhas Meta com erro", async () => {
    vi.stubEnv("META_AD_ACCOUNT_ID", "act_123");
    vi.stubEnv("META_ADS_TOKEN", "tok");
    vi.stubGlobal("fetch", async () =>
      json({ error: { message: "Invalid OAuth access token" } }, 400),
    );
    const { syncMetaAds } = await import("./meta-ads");
    const { db, writes } = fakeDb([{ id: "r1", external_account_id: "c1" }]);
    const r = await syncMetaAds(db);
    expect(r).toMatchObject({ configured: true, ok: false });
    expect(writes.at(-1)!.values).toMatchObject({ last_sync_status: "error" });
  });
});
