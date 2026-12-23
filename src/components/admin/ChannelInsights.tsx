/* eslint-disable @typescript-eslint/no-explicit-any -- tabela ad_channels com colunas dinâmicas */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/admin/AdminHeader";
import { StatusPill } from "@/components/StatusPill";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { euro } from "@/lib/cart";
import { syncMetaAdsNow } from "@/lib/suppliers.functions";
import { SITE } from "@/lib/site";
import { platformStats, PLATFORMS } from "@/lib/traffic";
import { num, pct, useTraffic } from "@/lib/traffic-data";

type Platform = (typeof PLATFORMS)[number]["key"];

/**
 * Por plataforma: ligação à conta de anúncios, campanhas a correr, resultados medidos pela loja e
 * os produtos que mais rendem. Sem ligação à conta, gasto e cliques ficam por mostrar (nunca inventados).
 */
export function ChannelInsights() {
  const traffic = useTraffic(30);
  const accounts = useQuery({
    queryKey: ["admin", "ad_channels", "insights"],
    queryFn: async () => {
      const { data } = await (supabase.from("ad_channels") as any).select("platform,name,status,last_sync_status,spend,revenue,clicks,impressions,is_demo");
      return (data ?? []) as {
        platform: string;
        name: string;
        status: string;
        last_sync_status: string;
        is_demo: boolean;
        spend: number;
        clicks: number;
        impressions: number;
      }[];
    },
  });
  const since7 = new Date(Date.now() - 7 * 864e5).toISOString();
  const sessions = traffic.data?.sessions ?? [];
  const name = (id: string) => traffic.data?.names.get(id)?.title ?? "Produto removido";

  return (
    <div className="space-y-6">
      {traffic.isError && <p role="alert" className="text-destructive">{(traffic.error as Error).message}</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {PLATFORMS.map((p) => {
          const st = platformStats(sessions, p.key, since7);
          const rows = (accounts.data ?? []).filter((a) => a.platform === p.key);
          const connected = rows.some((a) => a.last_sync_status === "connected");
          const spend = rows.reduce((t, a) => t + Number(a.spend || 0), 0);
          // Só campanhas sincronizadas da conta (não linhas planeadas à mão nem de demonstração).
          const planned = rows
            .filter((a) => a.status === "Ativo" && a.last_sync_status === "connected" && !a.is_demo)
            .map((a) => a.name);
          const running = [...new Set([...st.liveCampaigns, ...(connected ? planned : [])])];
          return (
            <Panel key={p.key}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-xl">{p.key}</h3>
                {connected ? <StatusPill tone="pass">Conta ligada</StatusPill> : <StatusPill tone="none">Conta não ligada</StatusPill>}
              </div>
              {p.key === "Meta" && <MetaSyncButton />}
              {!connected && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {p.key === "Email"
                    ? "Visitas vindas de newsletters e emails."
                    : "Sem acesso à conta de anúncios: gasto, impressões e cliques não aparecem. Visitas e vendas são medidas pela loja através dos links de campanha."}
                </p>
              )}

              <div className="mt-3 flex items-center gap-2 text-sm">
                <span className={`inline-block h-2 w-2 rounded-full ${running.length ? "bg-[var(--success,#2f6b3a)]" : "bg-muted-foreground/40"}`} aria-hidden />
                {running.length ? (
                  <span>
                    {running.length} {running.length === 1 ? "campanha a correr" : "campanhas a correr"}:{" "}
                    <span className="text-muted-foreground">{running.slice(0, 3).join(", ")}</span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">Nenhuma campanha com visitas nos últimos 7 dias</span>
                )}
              </div>

              <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                <Stat label={p.key === "Email" ? "Visitas" : "Visitas pagas"} value={num(st.paid.sessions)} />
                {p.key !== "Email" && <Stat label="Orgânicas" value={num(st.organic.sessions)} />}
                <Stat label="Conversão" value={pct(st.all.conversionRate)} />
                <Stat label="Carrinho" value={pct(st.all.cartRate)} />
                <Stat label="Encomendas" value={num(st.all.orders)} />
                <Stat label="Receita" value={euro(st.all.revenue)} />
                {connected && spend > 0 && (
                  <>
                    <Stat label="Gasto" value={euro(spend)} />
                    <Stat label="Retorno" value={`${(st.paid.revenue / spend).toFixed(1)}×`} />
                    <Stat label="Custo/encomenda" value={st.paid.orders ? euro(spend / st.paid.orders) : "—"} />
                  </>
                )}
              </dl>

              <h4 className="mt-4 text-xs text-muted-foreground">Produtos que mais rendem (30 dias)</h4>
              <ol className="mt-1 space-y-1 text-sm">
                {st.top.map((t) => (
                  <li key={t.id}>
                    <span className="block truncate">{name(t.id)}</span>
                    <span className="num block text-xs text-muted-foreground">
                      {t.orders} encomendas · {t.carts} no carrinho · {t.views} vistas
                    </span>
                  </li>
                ))}
                {!st.top.length && <li className="text-muted-foreground">Sem dados.</li>}
              </ol>
            </Panel>
          );
        })}
      </div>
      <CampaignLink />
    </div>
  );
}

function MetaSyncButton() {
  const qc = useQueryClient();
  const sync = useMutation({
    mutationFn: () => syncMetaAdsNow(),
    onSuccess: (r) => {
      if (!r.configured) toast.error(`Faltam na Vercel: ${r.env.join(", ")}. Defina-as e faça redeploy.`);
      else if (!r.ok) toast.error(r.error);
      else toast.success(`${r.campaigns} campanhas sincronizadas, ${euro(r.spend)} gastos em 30 dias`);
      void qc.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <Button variant="outline" size="sm" className="mt-2" onClick={() => sync.mutate()} disabled={sync.isPending}>
      {sync.isPending ? "A sincronizar…" : "Sincronizar Meta Ads"}
    </Button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}

const PRESETS: Record<Platform | "Outro", { source: string; medium: string }> = {
  Meta: { source: "instagram", medium: "paid_social" },
  Google: { source: "google", medium: "cpc" },
  TikTok: { source: "tiktok", medium: "paid_social" },
  Pinterest: { source: "pinterest", medium: "cpc" },
  Email: { source: "newsletter", medium: "email" },
  Outro: { source: "parceiro", medium: "referral" },
};

/** Cria o link de campanha (UTM) que liga cada anúncio às visitas e vendas na loja. */
function CampaignLink() {
  const [platform, setPlatform] = useState<keyof typeof PRESETS>("Meta");
  const [campaign, setCampaign] = useState("");
  const [path, setPath] = useState("/");
  const base = SITE.url || (typeof window !== "undefined" ? window.location.origin : "");
  const slug = campaign.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const p = PRESETS[platform];
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}${path.includes("?") ? "&" : "?"}${new URLSearchParams({ utm_source: p.source, utm_medium: p.medium, utm_campaign: slug || "campanha" })}`;
  return (
    <Panel>
      <h3 className="text-xl">Link de campanha</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Use este link no anúncio ou no email. É assim que a loja sabe de que campanha veio cada visita e cada venda. O Google
        Ads e o TikTok acrescentam a sua marca automaticamente, mas o link com campanha dá mais detalhe.
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <label className="text-sm">
          Plataforma
          <select value={platform} onChange={(e) => setPlatform(e.target.value as keyof typeof PRESETS)} className="mt-1 h-10 w-full border bg-card px-2">
            {Object.keys(PRESETS).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Nome da campanha
          <input value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="Inverno mocassins" className="mt-1 h-10 w-full border bg-card px-3" />
        </label>
        <label className="text-sm">
          Página de destino
          <input value={path} onChange={(e) => setPath(e.target.value)} placeholder="/shop?categoria=Calçado" className="mt-1 h-10 w-full border bg-card px-3" />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 break-all bg-[var(--plate)] px-2 py-2 text-xs">{url}</code>
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            navigator.clipboard.writeText(url).then(
              () => toast.success("Link copiado."),
              () => toast.error("Não foi possível copiar."),
            )
          }
        >
          Copiar
        </Button>
      </div>
    </Panel>
  );
}
