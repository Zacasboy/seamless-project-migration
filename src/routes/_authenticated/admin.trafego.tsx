import { createFileRoute } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { AdminHeader, Panel } from "@/components/admin/AdminHeader";
import { TrafficChart } from "@/components/admin/TrafficChart";
import { BAR_COLOR, CHANNEL_INFO, FUNNEL_COLORS, type ChannelKey } from "@/lib/attribution";
import { euro } from "@/lib/cart";
import {
  allPages,
  byChannel,
  campaigns,
  countries,
  daily,
  devices,
  exitPages,
  funnel,
  landingPages,
  paths,
  summarize,
  topProducts,
} from "@/lib/traffic";
import { countryName, num, pct, PERIODS, useTraffic, type Period } from "@/lib/traffic-data";

export const Route = createFileRoute("/_authenticated/admin/trafego")({ component: Page });

const DEVICE_LABEL: Record<string, string> = { mobile: "Telemóvel", tablet: "Tablet", desktop: "Computador" };

function Page() {
  const [days, setDays] = useState<Period>(30);
  const [focus, setFocus] = useState<ChannelKey | null>(null);
  const q = useTraffic(days);
  const all = q.data?.sessions ?? [];
  const s = focus ? all.filter((x) => x.channel === focus) : all;
  const channels = byChannel(all);
  const t = summarize(s);
  const f = funnel(s);
  const name = (id: string) => q.data?.names.get(id)?.title ?? "Produto removido";

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Tráfego"
        intro="Todas as visitas à loja, medidas pela própria loja: sem cookies nem dados pessoais, por isso conta todos os visitantes (o Google Analytics só conta quem aceita cookies)."
        actions={
          <div role="radiogroup" aria-label="Período" className="flex overflow-hidden rounded border bg-card">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={days === p}
                onClick={() => setDays(p)}
                className={`px-3 py-1.5 text-sm ${days === p ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
              >
                {p} dias
              </button>
            ))}
          </div>
        }
      />

      {q.isError && <p role="alert" className="text-destructive">{(q.error as Error).message}</p>}
      {q.isLoading && <p aria-busy="true">A carregar…</p>}

      {q.data && (
        <>
          {/* Canais: escolher um para focar toda a página */}
          <nav aria-label="Focar num canal" className="flex flex-wrap gap-2">
            <Chip on={!focus} onClick={() => setFocus(null)}>
              Todos os canais <span className="num opacity-70">{all.length}</span>
            </Chip>
            {channels.map((c) => (
              <Chip key={c.channel} on={focus === c.channel} onClick={() => setFocus(focus === c.channel ? null : c.channel)} color={CHANNEL_INFO[c.channel].color}>
                {CHANNEL_INFO[c.channel].label} <span className="num opacity-70">{c.sessions}</span>
              </Chip>
            ))}
          </nav>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi label="Visitas" value={num(t.sessions)} />
            <Kpi label="Páginas vistas" value={num(t.pageviews)} note={`${num(t.pagesPerSession, 1)} por visita`} />
            <Kpi label="Saíram logo" value={pct(t.bounceRate)} note="só viram 1 página" />
            <Kpi label="Adicionaram ao carrinho" value={pct(t.cartRate)} />
            <Kpi label="Conversão" value={pct(t.conversionRate)} note={`${num(t.orders)} encomendas`} />
            <Kpi label="Receita" value={euro(t.revenue)} />
          </div>

          <Panel>
            <h2 className="text-xl">Visitas por dia{focus ? ` · ${CHANNEL_INFO[focus].label}` : " por canal"}</h2>
            <div className="mt-4">
              <TrafficChart data={daily(all, days)} channels={channels.map((c) => c.channel)} focus={focus} />
            </div>
            {!focus && channels.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legenda">
                {channels.map((c) => (
                  <li key={c.channel} className="flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5" style={{ background: CHANNEL_INFO[c.channel].color }} />
                    {CHANNEL_INFO[c.channel].label}
                  </li>
                ))}
              </ul>
            )}
            {all.length === 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                Ainda sem visitas registadas neste período. A medição começa a contar a partir desta atualização.
              </p>
            )}
          </Panel>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel>
              <h2 className="text-xl">Quantos chegaram a comprar</h2>
              <p className="mt-1 text-sm text-muted-foreground">Cada passo mostra quantas visitas o atingiram e quantas seguiram do passo anterior.</p>
              <ol className="mt-4 space-y-3">
                {f.map((x, i) => {
                  const prev = i ? f[i - 1]!.n : x.n;
                  return (
                    <li key={x.step}>
                      <div className="flex justify-between text-sm">
                        <span>{x.step}</span>
                        <span className="num">
                          {num(x.n)}
                          {i > 0 && <span className="ml-2 text-muted-foreground">{pct(prev ? x.n / prev : 0)} do passo anterior</span>}
                        </span>
                      </div>
                      <div className="mt-1 h-2 bg-muted">
                        <div className="h-full" style={{ width: `${f[0]!.n ? (x.n / f[0]!.n) * 100 : 0}%`, background: FUNNEL_COLORS[i] }} />
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Panel>

            <Panel>
              <h2 className="text-xl">Canais</h2>
              <p className="mt-1 text-sm text-muted-foreground">Clique num canal para focar a página nele.</p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm [&_td]:pr-3 [&_th]:pr-3">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="py-2 font-normal">Canal</th>
                      <th className="py-2 text-right font-normal">Visitas</th>
                      <th className="py-2 text-right font-normal">Carrinho</th>
                      <th className="py-2 text-right font-normal">Conversão</th>
                      <th className="py-2 text-right font-normal">Receita</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {channels.map((c) => (
                      <tr key={c.channel} className={focus === c.channel ? "bg-muted" : ""}>
                        <td className="py-2">
                          <button type="button" className="flex items-center gap-2 text-left hover:underline" onClick={() => setFocus(focus === c.channel ? null : c.channel)}>
                            <span className="inline-block h-2.5 w-2.5 shrink-0" style={{ background: CHANNEL_INFO[c.channel].color }} />
                            {CHANNEL_INFO[c.channel].label}
                          </button>
                        </td>
                        <td className="num py-2 text-right">{num(c.sessions)}</td>
                        <td className="num py-2 text-right">{pct(c.cartRate)}</td>
                        <td className="num py-2 text-right">{pct(c.conversionRate)}</td>
                        <td className="num py-2 text-right">{euro(c.revenue)}</td>
                      </tr>
                    ))}
                    {!channels.length && (
                      <tr>
                        <td colSpan={5} className="py-3 text-muted-foreground">Sem visitas.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          <h2 className="pt-2 text-2xl">Comportamento{focus ? ` · ${CHANNEL_INFO[focus].label}` : ""}</h2>
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            <List title="Páginas de entrada" hint="Onde as visitas começaram." rows={landingPages(s)} total={s.length} />
            <List title="Páginas de saída" hint="A última página antes de sair." rows={exitPages(s)} total={s.length} />
            <List title="Páginas mais vistas" rows={allPages(s)} total={t.pageviews} />
            <List title="Percursos mais comuns" hint="As primeiras páginas de cada visita." rows={paths(s)} total={s.length} wrap />
            <Panel>
              <h3 className="text-lg">Produtos que mais rendem</h3>
              <p className="text-xs text-muted-foreground">Por encomendas, depois carrinhos e visualizações.</p>
              <ol className="mt-3 space-y-2 text-sm">
                {topProducts(s, 8).map((p) => (
                  <li key={p.id}>
                    <span className="block truncate">{name(p.id)}</span>
                    <span className="num block text-xs text-muted-foreground">
                      {p.orders} encomendas · {p.carts} no carrinho · {p.views} vistas
                    </span>
                  </li>
                ))}
                {!topProducts(s, 1).length && <li className="text-muted-foreground">Sem dados.</li>}
              </ol>
            </Panel>
            <List title="Dispositivos" rows={devices(s).map(([d, n]) => [DEVICE_LABEL[d] ?? d, n] as [string, number])} total={s.length} />
            <List
              title="Países"
              hint="De onde vêm as visitas (só o país, sem cidade nem distrito)."
              rows={countries(s).map(([c, n]) => [countryName(c), n] as [string, number])}
              total={s.length}
            />
          </div>

          <Panel>
            <h2 className="text-xl">Campanhas</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Visitas que chegaram por links com <code>utm_campaign</code>. Crie esses links em Canais e anúncios.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm [&_td]:pr-3 [&_th]:pr-3">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-2 font-normal">Campanha</th>
                    <th className="py-2 font-normal">Canal · origem</th>
                    <th className="py-2 text-right font-normal">Visitas</th>
                    <th className="py-2 text-right font-normal">Encomendas</th>
                    <th className="py-2 text-right font-normal">Receita</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {campaigns(s).map((c) => (
                    <tr key={`${c.channel}${c.source}${c.campaign}`}>
                      <td className="py-2">{c.campaign}</td>
                      <td className="py-2 text-muted-foreground">
                        {CHANNEL_INFO[c.channel].label} · {c.source}
                      </td>
                      <td className="num py-2 text-right">{num(c.sessions)}</td>
                      <td className="num py-2 text-right">{num(c.orders)}</td>
                      <td className="num py-2 text-right">{euro(c.revenue)}</td>
                    </tr>
                  ))}
                  {!campaigns(s).length && (
                    <tr>
                      <td colSpan={5} className="py-3 text-muted-foreground">Ainda sem visitas de campanhas.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
          {q.data.truncated && <p className="text-xs text-muted-foreground">Mostradas as primeiras 50 000 ações do período.</p>}
        </>
      )}
    </div>
  );
}

function Chip({ on, onClick, color, children }: { on: boolean; onClick: () => void; color?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded border px-3 py-1.5 text-sm ${on ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}
    >
      {color && <span className="inline-block h-2.5 w-2.5" style={{ background: color }} />}
      {children}
    </button>
  );
}

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="num mt-1 text-2xl">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function List({ title, hint, rows, total, wrap }: { title: string; hint?: string; rows: [string, number][]; total?: number; wrap?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <Panel>
      <h3 className="text-lg">{title}</h3>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <ul className="mt-3 space-y-2 text-sm">
        {rows.map(([k, n]) => (
          <li key={k}>
            <div className="flex justify-between gap-3">
              <span className={wrap ? "break-words" : "truncate"} title={k}>
                {k}
              </span>
              {(
                <span className="num shrink-0">
                  {num(n)}
                  {total ? <span className="ml-1 text-muted-foreground">{pct(n / total)}</span> : null}
                </span>
              )}
            </div>
            {(
              <div className="mt-1 h-1 bg-muted">
                <div className="h-full" style={{ width: `${(n / max) * 100}%`, background: BAR_COLOR }} />
              </div>
            )}
          </li>
        ))}
        {!rows.length && <li className="text-muted-foreground">Sem dados.</li>}
      </ul>
    </Panel>
  );
}
