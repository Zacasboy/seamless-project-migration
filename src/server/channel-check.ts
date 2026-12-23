// Verificação automática dos canais de importação (fornecedores selecionados no painel).
// Corre ao abrir o painel de fornecedores e na tarefa periódica (/api/cron/sync-stock).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { assessChannel, channelOf, type ChannelCheck } from "@/lib/channels";
import { groupBy } from "./batch";
import { ADAPTERS } from "./suppliers";

type Db = SupabaseClient<Database>;

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

async function pingWithTimeout(fn: () => Promise<unknown>, ms = 8000) {
  try {
    await Promise.race([
      fn(),
      new Promise<never>((_, r) => setTimeout(() => r(new Error("tempo esgotado")), ms)),
    ]);
    return { ok: true as const, error: null };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "erro" };
  }
}

export async function runChannelCheck(db: Db, opts: { write: boolean }): Promise<ChannelCheck[]> {
  const [{ data: suppliers, error }, { data: products }, { data: links }] = await Promise.all([
    db.from("suppliers").select("id, name, website").eq("connected", true).order("name"),
    db.from("products").select("supplier, created_at, stock_status").limit(5000),
    db.from("product_supplier_links").select("supplier_id, last_checked_at").limit(5000),
  ]);
  if (error) throw new Error(error.message);

  // As ligações são testadas ao mesmo tempo: um fornecedor lento não atrasa os outros.
  const checked = await Promise.all(
    (suppliers ?? []).map(async (s) => {
      const ch = channelOf(s.name);
      const linkedCount = (links ?? []).filter((l) => l.supplier_id === s.id).length;
      // Canais por API: só contam os produtos ligados ao fornecedor (os exemplos antigos não).
      const mine = (products ?? []).filter((p) => norm(p.supplier) === norm(s.name));
      const lastImport =
        mine
          .map((p) => p.created_at)
          .sort()
          .at(-1) ?? null;
      const lastStockCheck =
        (links ?? [])
          .filter((l) => l.supplier_id === s.id && l.last_checked_at)
          .map((l) => l.last_checked_at!)
          .sort()
          .at(-1) ?? null;

      let api: Parameters<typeof assessChannel>[0]["api"];
      if (ch.method === "api" && ch.provider) {
        const a = ADAPTERS[ch.provider];
        api = { configured: a.configured(), env: a.env };
        if (api.configured) Object.assign(api, await pingWithTimeout(() => a.ping()));
      }
      const verdict = assessChannel({
        method: ch.method,
        products: ch.method === "api" ? linkedCount : mine.length,
        unknownStock: mine.filter((p) => p.stock_status === "unknown").length,
        lastImport,
        lastStockCheck,
        api,
      });
      const check: ChannelCheck = {
        supplierId: s.id,
        name: s.name,
        website: s.website,
        method: ch.method,
        docsUrl: ch.docsUrl ?? null,
        products: ch.method === "api" ? linkedCount : mine.length,
        lastActivity: lastStockCheck ?? lastImport,
        ...verdict,
      };
      const status =
        ch.method === "api"
          ? !api?.configured
            ? "not_configured"
            : api.ok
              ? "connected"
              : "error"
          : ch.method === "none"
            ? "not_applicable"
            : "csv";
      const values = {
        api_connection_status: status,
        // Com a API a responder, o erro que está gravado é o da sincronização: não se apaga aqui.
        ...(ch.method === "api" && api?.ok
          ? {}
          : {
              last_sync_error:
                verdict.state === "fail" || verdict.state === "warn"
                  ? verdict.message.slice(0, 500)
                  : null,
            }),
      };
      return { check, values };
    }),
  );

  if (opts.write) {
    // Uma escrita por resultado diferente, e não uma por fornecedor.
    const groups = groupBy(checked, (c) => JSON.stringify(c.values));
    await Promise.all(
      [...groups.values()].map((g) =>
        db
          .from("suppliers")
          .update(g[0]!.values)
          .in(
            "id",
            g.map((c) => c.check.supplierId),
          ),
      ),
    );
  }
  return checked.map((c) => c.check);
}
