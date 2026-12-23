// Sincronização da conta de anúncios Meta (Facebook + Instagram) para a tabela ad_channels.
// Lê as campanhas e os resultados dos últimos 30 dias na Marketing API, com um token de
// utilizador de sistema só de leitura (ads_read). Corre na tarefa diária e no botão do painel.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Db = SupabaseClient<Database>;

export const META_ENV = ["META_AD_ACCOUNT_ID", "META_ADS_TOKEN"] as const;
const GRAPH = "https://graph.facebook.com";

function config() {
  const raw = process.env["META_AD_ACCOUNT_ID"]?.trim() ?? "";
  const token = process.env["META_ADS_TOKEN"]?.trim() ?? "";
  const digits = raw.replace(/^act_/i, "");
  if (!/^\d+$/.test(digits) || !token) return null;
  const version = process.env["META_GRAPH_VERSION"]?.trim() || "v26.0";
  return { account: `act_${digits}`, token, version };
}

export function metaAdsConfigured() {
  return config() !== null;
}

type Action = { action_type: string; value: string };
type Insight = {
  campaign_id: string;
  campaign_name: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  actions?: Action[];
  action_values?: Action[];
};
type Campaign = { id: string; name: string; effective_status: string };

// A Meta conta a mesma compra em vários tipos de ação; usa-se o primeiro que existir.
const PURCHASE = ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"];
export function purchaseValue(list: Action[] | undefined) {
  for (const t of PURCHASE) {
    const a = list?.find((x) => x.action_type === t);
    if (a) return Number(a.value) || 0;
  }
  return 0;
}

// Tudo o que não está a correr (pausado, arquivado, terminado) conta como pausado.
export function statusLabel(effective: string) {
  return effective === "ACTIVE" ? "Ativo" : "Pausado";
}

const MAX_PAGES = 20;

async function getAll<T>(url: string, token: string): Promise<T[]> {
  const out: T[] = [];
  let next: string | undefined = url;
  for (let page = 0; next; page++) {
    if (page >= MAX_PAGES) throw new Error("Meta: demasiadas páginas de resultados");
    const res: Response = await fetch(next, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20000),
    });
    const body = (await res.json().catch(() => ({}))) as {
      data?: T[];
      paging?: { next?: string };
      error?: { message?: string };
    };
    if (!res.ok || body.error)
      throw new Error(`Meta: ${body.error?.message ?? `HTTP ${res.status}`}`.slice(0, 300));
    out.push(...(body.data ?? []));
    next = body.paging?.next;
  }
  return out;
}

export type MetaSyncResult =
  | { configured: false; env: readonly string[] }
  | { configured: true; ok: true; campaigns: number; spend: number }
  | { configured: true; ok: false; error: string };

const must = ({ error }: { error: { message: string } | null }) => {
  if (error) throw new Error(error.message);
};

export async function syncMetaAds(db: Db): Promise<MetaSyncResult> {
  const cfg = config();
  const now = new Date().toISOString();
  if (!cfg) {
    // Sem credenciais, as linhas sincronizadas antes deixam de aparecer como ligadas.
    await db
      .from("ad_channels")
      .update({ last_sync_status: "not_configured" })
      .eq("platform", "Meta")
      .not("external_account_id", "is", null);
    return { configured: false, env: META_ENV };
  }
  const base = `${GRAPH}/${cfg.version}/${cfg.account}`;

  try {
    const account = await fetch(`${base}?fields=currency`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
      signal: AbortSignal.timeout(20000),
    });
    const info = (await account.json().catch(() => ({}))) as {
      currency?: string;
      error?: { message?: string };
    };
    if (!account.ok || info.error)
      throw new Error(`Meta: ${info.error?.message ?? `HTTP ${account.status}`}`.slice(0, 300));
    // O painel mostra tudo em euros; outra moeda daria números errados.
    if (info.currency && info.currency !== "EUR")
      throw new Error(`Meta: a conta de anúncios usa ${info.currency}; o painel só mostra EUR.`);

    const [campaigns, insights] = await Promise.all([
      getAll<Campaign>(`${base}/campaigns?fields=id,name,effective_status&limit=200`, cfg.token),
      getAll<Insight>(
        `${base}/insights?level=campaign&date_preset=last_30d&limit=200&fields=campaign_id,campaign_name,spend,impressions,clicks,actions,action_values`,
        cfg.token,
      ),
    ]);
    const byId = new Map(insights.map((i) => [i.campaign_id, i]));
    // Só entram campanhas ativas ou com resultados nos últimos 30 dias.
    const keep = campaigns.filter((c) => c.effective_status === "ACTIVE" || byId.has(c.id));

    const { data: existing, error: readError } = await db
      .from("ad_channels")
      .select("id, external_account_id")
      .eq("platform", "Meta")
      .not("external_account_id", "is", null);
    if (readError) throw new Error(readError.message);
    const rowOf = new Map((existing ?? []).map((r) => [r.external_account_id!, r.id]));

    let spend = 0;
    const rows = keep.map((c) => {
      const i = byId.get(c.id);
      const values = {
        name: c.name.slice(0, 120),
        platform: "Meta",
        status: statusLabel(c.effective_status),
        external_account_id: c.id,
        spend: Number(i?.spend ?? 0) || 0,
        impressions: Math.round(Number(i?.impressions ?? 0)) || 0,
        clicks: Math.round(Number(i?.clicks ?? 0)) || 0,
        conversions: Math.round(purchaseValue(i?.actions)),
        revenue: purchaseValue(i?.action_values),
        last_sync_status: "connected",
        last_synced_at: now,
        is_demo: false,
      };
      spend += values.spend;
      return values;
    });
    // Uma escrita para as campanhas já gravadas e outra para as novas.
    const known = rows.flatMap((r) => {
      const id = rowOf.get(r.external_account_id);
      return id ? [{ ...r, id }] : [];
    });
    const fresh = rows.filter((r) => !rowOf.has(r.external_account_id));
    if (known.length) must(await db.from("ad_channels").upsert(known, { onConflict: "id" }));
    if (fresh.length) must(await db.from("ad_channels").insert(fresh));

    // Campanhas sincronizadas antes que já não correm nem tiveram resultados: zera os números.
    const gone = [...rowOf.keys()].filter(
      (k) => k !== cfg.account && !keep.some((c) => c.id === k),
    );
    if (gone.length) {
      must(
        await db
          .from("ad_channels")
          .update({
            status: "Pausado",
            spend: 0,
            impressions: 0,
            clicks: 0,
            conversions: 0,
            revenue: 0,
            last_sync_status: "connected",
            last_synced_at: now,
          })
          .in("external_account_id", gone),
      );
    }

    // Conta sem campanhas: fica ligada através de uma linha da própria conta,
    // que é apagada assim que houver campanhas.
    if (keep.length && rowOf.has(cfg.account)) {
      must(await db.from("ad_channels").delete().eq("id", rowOf.get(cfg.account)!));
    } else if (!keep.length && !rowOf.size) {
      must(
        await db.from("ad_channels").insert({
          name: "Conta Meta Ads",
          platform: "Meta",
          status: "Pausado",
          external_account_id: cfg.account,
          last_sync_status: "connected",
          last_synced_at: now,
        }),
      );
    } else if (!keep.length) {
      must(
        await db
          .from("ad_channels")
          .update({ last_sync_status: "connected", last_synced_at: now })
          .eq("platform", "Meta")
          .not("external_account_id", "is", null),
      );
    }

    return { configured: true, ok: true, campaigns: keep.length, spend };
  } catch (e) {
    const message = e instanceof Error ? e.message : "erro";
    console.error("[meta-ads]", message);
    // O cartão deixa de dizer "ligada" quando o token expira ou perde acesso.
    await db
      .from("ad_channels")
      .update({ last_sync_status: "error", last_synced_at: now })
      .eq("platform", "Meta")
      .not("external_account_id", "is", null);
    return { configured: true, ok: false, error: message };
  }
}
