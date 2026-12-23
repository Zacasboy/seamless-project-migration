import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { AdminHeader, Panel } from "@/components/admin/AdminHeader";
import { HBars } from "@/components/admin/Charts";
import { KpiCard, GlassSkeleton } from "@/components/admin/glass/Glass";
import {
  FunnelChart,
  MeterList,
  RingGauge,
  SegmentedTabs,
  SignalDot,
  StatStrip,
  TechLabel,
} from "@/components/admin/glass/Tech";
import { Activity, Gauge, MousePointerClick, TrendingUp, Users } from "lucide-react";
import { StatusPill } from "@/components/StatusPill";
import { OpportunitiesSection } from "@/components/admin/Opportunities";
import { euro } from "@/lib/cart";
import { CHANNEL_INFO, type ChannelKey } from "@/lib/attribution";
import {
  AGE_FACTS,
  COMPETITORS,
  DIMS,
  HORIZONS,
  MARKET,
  MARKET_NOTES,
  PESTEL,
  QUAD,
  SOURCES,
  SWOT,
  ageRank,
  behaviour,
  campaignStats,
  categoryPortfolio,
  politicalClimate,
  rankTows,
  rankTrends,
  segments,
  type CategoryRow,
  type SourceKey,
  type Tone,
} from "@/lib/bi";
import { useBiData, useBiSettings, type BiSettings } from "@/lib/bi-data";

export const Route = createFileRoute("/_authenticated/admin/bi")({ component: Page });

const TABS = [
  ["decisao", "Decisão"],
  ["mercado", "Mercado"],
  ["tendencias", "Tendências"],
  ["contexto", "Idade e política"],
  ["pestel", "PESTEL"],
  ["swot", "SWOT e TOWS"],
  ["bcg", "Matriz BCG"],
  ["segmentacao", "Segmentação"],
  ["comportamento", "Comportamento"],
  ["concorrencia", "Concorrência"],
  ["estrategico", "Marketing estratégico"],
  ["operacional", "Campanhas e operacional"],
  ["oportunidades", "Oportunidades"],
] as const;
type Tab = (typeof TABS)[number][0];
const TAB_GROUPS: { group: string; keys: Tab[] }[] = [
  { group: "Visão", keys: ["decisao", "oportunidades"] },
  {
    group: "Estratégico",
    keys: [
      "mercado",
      "tendencias",
      "contexto",
      "pestel",
      "swot",
      "bcg",
      "concorrencia",
      "estrategico",
    ],
  },
  { group: "Operacional", keys: ["segmentacao", "comportamento", "operacional"] },
];
const TAB_LABEL = Object.fromEntries(TABS) as Record<Tab, string>;

const pc = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v)
    ? "sem dados"
    : `${Math.round(v * 100).toLocaleString("pt-PT")}%`;

function Src({ k }: { k: SourceKey }) {
  const [label, href] = SOURCES[k];
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-xs text-muted-foreground underline underline-offset-2"
    >
      {label}
    </a>
  );
}
const Srcs = ({ list }: { list: readonly SourceKey[] }) =>
  list.length ? (
    <span className="flex flex-wrap gap-x-3">
      {list.map((k) => (
        <Src key={k} k={k} />
      ))}
    </span>
  ) : null;

function Decide({ children }: { children: ReactNode }) {
  return (
    <div className="glass relative flex flex-col gap-1 overflow-hidden rounded-[var(--radius)] py-3.5 pl-5 pr-4 text-sm">
      <span
        aria-hidden
        className="absolute inset-y-3 left-0 w-[3px] rounded-r-full bg-brand shadow-[0_0_14px_var(--brand-accent)]"
      />
      <TechLabel className="text-brand">Decisão</TechLabel>
      <p className="first-letter:uppercase">{children}</p>
    </div>
  );
}

function Range({
  id,
  label,
  value,
  onChange,
  min = 1,
  max = 5,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)_18px] items-center gap-2 text-xs text-muted-foreground">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-[var(--brand-accent)]"
      />
      <output htmlFor={id} className="num">
        {value}
      </output>
    </div>
  );
}

const Big = ({ v, l, children }: { v: ReactNode; l: string; children?: ReactNode }) => (
  <KpiCard label={l} value={String(v)} note={children} />
);

function Page() {
  const [tab, setTab] = useState<Tab>("decisao");
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (TABS.some(([k]) => k === h)) setTab(h as Tab);
  }, []);
  const go = (t: Tab) => {
    setTab(t);
    history.replaceState(null, "", `#${t}`);
  };
  const q = useBiData();
  const { s, update, where } = useBiSettings();
  const d = q.data;
  const cut = s.bcgCut ?? 10;
  const portfolio = d ? categoryPortfolio(d.products, d.items, d.views, Date.now(), cut / 100) : [];
  const beh = d ? behaviour(d.views) : null;
  const seg = d ? segments(d.products, d.customers) : null;
  const camp = d ? campaignStats(d.channels) : null;

  return (
    <div className="flex flex-col gap-6">
      <AdminHeader
        title="Business Intelligence"
        intro="Análises de marketing estratégico e operacional da Pallessiani, cada uma com uma decisão. Os números da loja vêm das encomendas, produtos, visitas e canais; o contexto de mercado tem fonte."
      />
      {d && beh && seg && camp ? (
        <StatStrip
          items={[
            {
              icon: Activity,
              value: beh.sessions.toLocaleString("pt-PT"),
              label: "Sessões, 60 dias",
            },
            {
              icon: MousePointerClick,
              value: pc(beh.sessions ? beh.funnel[4]!.v / beh.sessions : null),
              label: "Conversão da loja",
              tone:
                beh.sessions < 100
                  ? "none"
                  : beh.funnel[4]!.v / beh.sessions >= 0.01
                    ? "pass"
                    : "fail",
            },
            {
              icon: Users,
              value: seg.customers.toLocaleString("pt-PT"),
              label: `Clientes · ${seg.consent} com consentimento`,
            },
            {
              icon: TrendingUp,
              value:
                camp.roas == null
                  ? "—"
                  : `${camp.roas.toLocaleString("pt-PT", { maximumFractionDigits: 1 })}×`,
              label: `Retorno dos anúncios · ${camp.linked} contas`,
              tone: camp.roas == null ? "none" : camp.roas >= 3 ? "pass" : "warn",
            },
            {
              icon: Gauge,
              value: `${s.bcgCut ?? 10}%`,
              label: "Corte de quota da BCG",
            },
          ]}
        />
      ) : (
        q.isLoading && (
          <div className="flex flex-wrap gap-2" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <GlassSkeleton key={i} className="h-[58px] w-[170px] rounded-2xl" />
            ))}
          </div>
        )
      )}
      <SegmentedTabs
        id="bi-tabs"
        label="Análises"
        value={tab}
        onChange={go}
        groups={TAB_GROUPS.map((g) => ({
          group: g.group,
          items: g.keys.map((k) => [k, TAB_LABEL[k]] as const),
        }))}
      />
      {where === "error" && (
        <p role="alert" className="text-sm text-destructive">
          Não foi possível ler as ponderações guardadas. As alterações ficam neste navegador até a
          ligação voltar.
        </p>
      )}
      {!!d?.failed.length && (
        <p role="alert" className="text-sm text-destructive">
          Não foi possível ler: {d.failed.join(", ")}. As análises que usam esses dados aparecem
          vazias até a leitura voltar a funcionar.
        </p>
      )}
      {d?.truncated && (
        <p role="status" className="text-sm text-muted-foreground">
          Há mais registos do que o painel lê de uma vez: os totais usam os mais recentes e podem
          estar incompletos.
        </p>
      )}
      {where === "local" && (
        <p role="status" className="text-xs text-muted-foreground">
          As ponderações ficam guardadas só neste navegador até ser aplicada a atualização da base
          de dados bi_settings.
        </p>
      )}
      {q.isLoading && (
        <div
          className="grid gap-4 md:grid-cols-3"
          aria-busy="true"
          aria-label="A carregar dados da loja"
        >
          <GlassSkeleton className="h-40 md:col-span-2" />
          <GlassSkeleton className="h-40" />
          <GlassSkeleton className="h-56 md:col-span-3" />
        </div>
      )}
      {q.isError && (
        <p role="alert" className="text-destructive">
          {(q.error as Error).message}
        </p>
      )}
      {tab === "mercado" && <Mercado />}
      {tab === "tendencias" && <Tendencias />}
      {tab === "contexto" && <Contexto s={s} update={update} />}
      {tab === "pestel" && <PestelView s={s} update={update} />}
      {tab === "swot" && <SwotView s={s} update={update} />}
      {tab === "concorrencia" && <Concorrencia />}
      {tab === "estrategico" && <Estrategico s={s} />}
      {tab === "oportunidades" && <OpportunitiesSection />}
      {d && (
        <>
          {tab === "decisao" && (
            <Decisao s={s} portfolio={portfolio} beh={beh!} seg={seg!} camp={camp!} go={go} />
          )}
          {tab === "bcg" && (
            <Bcg rows={portfolio} cut={cut} setCut={(v) => update((p) => ({ ...p, bcgCut: v }))} />
          )}
          {tab === "segmentacao" && <Segmentacao seg={seg!} s={s} />}
          {tab === "comportamento" && <Comportamento beh={beh!} />}
          {tab === "operacional" && <Operacional camp={camp!} beh={beh!} />}
        </>
      )}
    </div>
  );
}

type Upd = (fn: (p: BiSettings) => BiSettings) => void;
type Beh = ReturnType<typeof behaviour>;
type Seg = ReturnType<typeof segments>;
type Camp = ReturnType<typeof campaignStats>;

function Decisao({
  s,
  portfolio,
  beh,
  seg,
  camp,
  go,
}: {
  s: BiSettings;
  portfolio: CategoryRow[];
  beh: Beh;
  seg: Seg;
  camp: Camp;
  go: (t: Tab) => void;
}) {
  const tows = rankTows(s.swotW, s.swotOff)
    .filter((t) => !t.susp)
    .slice(0, 3);
  const pol = politicalClimate(s.pol);
  const age = ageRank(s.age);
  const trend = rankTrends()[0]!;
  const dogs = portfolio.filter((r) => r.q === "dog" && r.enough);
  const stars = portfolio.filter((r) => r.q === "star" && r.enough);
  const enough = portfolio.some((r) => r.enough);
  const conv = beh.sessions ? beh.funnel[4]!.v / beh.sessions : null;
  const ins: { a: string; tab: Tab; tone: Tone; t: string }[] = [
    {
      a: "Matriz BCG",
      tab: "bcg",
      tone: enough ? (dogs.length ? "warn" : "pass") : "none",
      t: enough
        ? `${stars.length ? `Investir em ${stars.map((r) => r.category).join(", ")}. ` : ""}${dogs.length ? `Rever ${dogs.map((r) => r.category).join(", ")}: pouco crescimento e pouca quota.` : "Nenhuma categoria em declínio."}`
        : "Ainda há poucas visitas e vendas por categoria; a matriz fica fiável com 20 visitas por categoria.",
    },
    { a: "Tendências", tab: "tendencias", tone: "warn", t: `${trend.t}: ${trend.a}` },
    {
      a: "Componente política",
      tab: "contexto",
      tone: pol.tone,
      t: `Clima ${pol.label}. Maior risco: ${pol.worst.t.toLowerCase()}. ${pol.worst.a}`,
    },
    {
      a: "Componente etária",
      tab: "contexto",
      tone: "info",
      t: `Público prioritário: ${age[0]!.label} e ${age[1]!.label} anos. Anúncios e fotografias pensados para estas idades.`,
    },
    {
      a: "Comportamento",
      tab: "comportamento",
      tone: beh.sessions >= 100 ? (conv! >= 0.01 ? "pass" : "fail") : "none",
      t: beh.sessions
        ? `${beh.sessions} sessões em 60 dias; ${pc(conv)} compraram. ${beh.sessions < 100 ? "Ainda pouco tráfego para conclusões." : conv! < 0.01 ? "Conversão abaixo de 1%: rever fotos, preço e checkout." : "Conversão saudável."}`
        : "Sem visitas registadas nos últimos 60 dias.",
    },
    {
      a: "Segmentação",
      tab: "segmentacao",
      tone: seg.customers ? "info" : "none",
      t: seg.customers
        ? `${seg.customers} clientes reais, ${seg.consent} com consentimento para marketing.`
        : "Ainda sem clientes reais: usa os segmentos de partida até haver vendas.",
    },
    {
      a: "Campanhas",
      tab: "operacional",
      tone: camp.linked ? (camp.roas != null && camp.roas >= 3 ? "pass" : "warn") : "none",
      t: camp.linked
        ? `Retorno de ${camp.roas == null ? "sem dados" : camp.roas.toLocaleString("pt-PT", { maximumFractionDigits: 1 }) + " vezes"} o investimento.`
        : "Nenhuma conta de anúncios ligada; liga em Canais e anúncios para medir custo por venda.",
    },
  ];
  const coverage = [
    ["Matriz BCG (portefólio de categorias)", "bcg", enough],
    ["Análise SWOT", "swot", true],
    ["Matriz TOWS", "swot", true],
    ["PESTEL", "pestel", true],
    ["Tendências", "tendencias", true],
    ["Campanhas", "operacional", camp.linked > 0],
    ["Segmentação", "segmentacao", seg.customers > 0],
    ["Comportamento", "comportamento", beh.sessions >= 100],
    ["Concorrência", "concorrencia", true],
    ["Mercado", "mercado", true],
    ["Marketing estratégico", "estrategico", true],
    ["Marketing operacional", "operacional", camp.linked > 0],
    ["Componente etária", "contexto", true],
    ["Componente política", "contexto", true],
  ] as [string, Tab, boolean][];
  const ready = coverage.filter(([, , ok]) => ok).length;
  const STATUS: Record<Tone, string> = {
    pass: "Agir",
    fail: "Urgente",
    warn: "Atenção",
    info: "Orientação",
    none: "Faltam dados",
  };
  const counts = ins.reduce<Record<Tone, number>>(
    (m, i) => ({ ...m, [i.tone]: (m[i.tone] ?? 0) + 1 }),
    { pass: 0, fail: 0, warn: 0, info: 0, none: 0 },
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Panel className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <TechLabel>Sinais · {ins.length} análises</TechLabel>
              <h2 className="mt-1 text-2xl">Insights de decisão</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Uma decisão por análise, recalculada com os dados da loja e as tuas ponderações.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["fail", "warn", "pass", "info", "none"] as Tone[])
                .filter((t) => counts[t])
                .map((t) => (
                  <span
                    key={t}
                    className="flex items-center gap-1.5 rounded-full border border-primary/10 bg-primary/[0.04] px-2.5 py-1 text-xs"
                  >
                    <SignalDot tone={t} />
                    <span className="num">{counts[t]}</span> {STATUS[t]}
                  </span>
                ))}
            </div>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2">
            {ins.map((i) => (
              <button
                key={i.a}
                type="button"
                onClick={() => go(i.tab)}
                className="spatial-lift group flex flex-col gap-2 rounded-xl border border-primary/[0.08] bg-primary/[0.03] p-3.5 text-left"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-medium">
                    <SignalDot tone={i.tone} />
                    {i.a}
                  </span>
                  <StatusPill tone={i.tone}>{STATUS[i.tone]}</StatusPill>
                </span>
                <span className="text-sm text-muted-foreground group-hover:text-foreground">
                  {i.t}
                </span>
              </button>
            ))}
          </div>
        </Panel>
        <Panel className="flex flex-col items-center gap-4 text-center">
          <TechLabel>Cobertura das análises</TechLabel>
          <RingGauge
            value={ready / coverage.length}
            size={132}
            label={`${ready} de ${coverage.length} análises prontas`}
            tone={ready === coverage.length ? "pass" : "info"}
            center={
              <span>
                <b className="num block text-3xl leading-none">{ready}</b>
                <span className="num text-xs text-muted-foreground">de {coverage.length}</span>
              </span>
            }
          />
          <ul className="w-full divide-y divide-primary/[0.06] text-left text-sm">
            {coverage.map(([l, t, ok]) => (
              <li key={l}>
                <button
                  type="button"
                  onClick={() => go(t)}
                  className="flex w-full items-center justify-between gap-3 py-1.5 hover:text-brand"
                  title={ok ? "Pronta" : "Precisa de mais dados"}
                >
                  <span className="truncate">{l}</span>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <SignalDot tone={ok ? "pass" : "warn"} />
                    {ok ? "Pronta" : "Mais dados"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel>
        <TechLabel>Matriz TOWS · pesos da SWOT</TechLabel>
        <h2 className="mt-1 text-2xl">Três prioridades estratégicas</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {tows.map((t, i) => (
            <div
              key={t.id}
              className="spatial-tilt relative flex flex-col gap-2 overflow-hidden rounded-xl border border-primary/[0.08] bg-primary/[0.03] p-4"
            >
              <span
                aria-hidden
                className="num pointer-events-none absolute -right-1 -top-3 font-display text-6xl text-primary/[0.05]"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="flex items-center justify-between gap-2">
                <StatusPill tone="info">{t.q}</StatusPill>
                <TechLabel>Prioridade {t.score}</TechLabel>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-primary/[0.06]">
                <div className="h-full rounded-full bg-brand" style={{ width: `${t.score}%` }} />
              </div>
              <b className="block">{t.t}</b>
              <p className="text-sm text-muted-foreground">{t.d}</p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function Mercado() {
  return (
    <div className="flex flex-col gap-6">
      <Decide>
        a moda é o que mais se compra online em Portugal e o mercado cresce, mas as plataformas
        chinesas lideram. Entrar por curadoria e confiança, não por preço.
      </Decide>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {MARKET.map((m) => (
          <Big key={m.label} v={m.value} l={m.label}>
            <Src k={m.src} />
          </Big>
        ))}
      </div>
      <Panel>
        <ul className="flex flex-col gap-2 text-sm">
          {MARKET_NOTES.map((m) => (
            <li key={m.text}>
              {m.text} <Src k={m.src} />
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          Estimativas privadas de mercado são ordem de grandeza; confirma com os teus próprios
          resultados.
        </p>
      </Panel>
    </div>
  );
}

function Tendencias() {
  const r = rankTrends();
  return (
    <div className="flex flex-col gap-6">
      <Decide>
        {r
          .slice(0, 2)
          .map((t) => t.a)
          .join(" ")}
      </Decide>
      <div className="grid gap-4 lg:grid-cols-3">
        {HORIZONS.map((h, i) => (
          <Panel key={h} className="flex flex-col gap-3">
            <h2 className="text-xl">{h}</h2>
            {r
              .filter((t) => t.h === i)
              .map((t) => (
                <div key={t.t} className="flex flex-col gap-1 border-t pt-3">
                  <div className="flex items-center gap-2">
                    <StatusPill tone={t.up ? "pass" : "fail"}>
                      {t.up ? "A subir" : "A descer"}
                    </StatusPill>
                    <span className="text-xs text-muted-foreground">Força {t.f} de 5</span>
                  </div>
                  <b>{t.t}</b>
                  <p className="text-sm">{t.fact}</p>
                  <p className="text-sm">
                    <b>Decisão:</b> {t.a}
                  </p>
                  <Srcs list={t.src} />
                </div>
              ))}
          </Panel>
        ))}
      </div>
    </div>
  );
}

function Contexto({ s, update }: { s: BiSettings; update: Upd }) {
  const age = ageRank(s.age);
  const pol = politicalClimate(s.pol);
  return (
    <div className="flex flex-col gap-6">
      <Decide>
        foca anúncios e fotografias em {age[0]!.label} e {age[1]!.label} anos. Clima político{" "}
        {pol.label}: {pol.worst.a}
      </Decide>
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl">Componente etária</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {AGE_FACTS.map((f) => (
            <Big key={f.label} v={f.value} l={f.label}>
              <Src k={f.src} />
            </Big>
          ))}
        </div>
        <Panel>
          <h3 className="text-lg">Prioridade por faixa etária</h3>
          <p className="text-sm text-muted-foreground">
            Os pesos iniciais são juízo nosso para uma loja de estilo clássico com preços entre 15 e
            110 €. Ajusta-os com o que vires nas vendas e nos anúncios.
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <HBars
              items={age.map((b) => ({
                label: `${b.label} anos`,
                value: b.w,
                text: `${b.w} de 5`,
              }))}
              max={5}
            />
            <div className="flex flex-col gap-2">
              {age.map((b) => (
                <div key={b.id}>
                  <Range
                    id={`age-${b.id}`}
                    label={b.label}
                    value={b.w}
                    onChange={(v) => update((p) => ({ ...p, age: { ...p.age, [b.id]: v } }))}
                  />
                  <p className="pl-[80px] text-xs text-muted-foreground">{b.why}</p>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl">Componente política</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Big v={pol.label[0]!.toUpperCase() + pol.label.slice(1)} l="Clima político para a loja">
            <StatusPill tone={pol.tone}>
              Saldo {pol.sc > 0 ? "+" : ""}
              {pol.sc}
            </StatusPill>
          </Big>
          <Big v={pol.o} l="Soma do impacto das oportunidades" />
          <Big v={pol.th} l="Soma do impacto das ameaças" />
        </div>
        <Panel className="divide-y">
          {[...pol.factors]
            .sort((a, b) => b.iv - a.iv)
            .map((p) => (
              <div key={p.id} className="grid gap-3 py-3 md:grid-cols-[minmax(0,1fr)_200px]">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <b>{p.t}</b>
                    <StatusPill tone={p.k === "o" ? "pass" : "warn"}>
                      {p.k === "o" ? "Oportunidade" : "Ameaça"}
                    </StatusPill>
                  </div>
                  <p className="text-sm">{p.f}</p>
                  <p className="text-sm">
                    <b>Decisão:</b> {p.a}
                  </p>
                  <Srcs list={p.src} />
                </div>
                <Range
                  id={`pol-${p.id}`}
                  label="Impacto"
                  value={p.iv}
                  onChange={(v) => update((x) => ({ ...x, pol: { ...x.pol, [p.id]: v } }))}
                />
              </div>
            ))}
        </Panel>
        <p className="text-xs text-muted-foreground">
          Estado a 14 de dezembro de 2026. Calendário eleitoral normal: legislativas e autárquicas
          em 2029, presidenciais em 2031.
        </p>
      </section>
    </div>
  );
}

function PestelView({ s, update }: { s: BiSettings; update: Upd }) {
  const fx = PESTEL.map((f) => {
    const o = s.pestel?.[f.id] ?? {};
    const i = o.i ?? f.i;
    const p = o.p ?? f.p;
    return { ...f, i, p, sc: i * p };
  }).sort((a, b) => b.sc - a.sc);
  const dim = DIMS.map((d) => {
    const a = fx.filter((f) => f.d === d);
    return { label: d, value: a.length ? a.reduce((t, f) => t + f.sc, 0) / a.length : 0 };
  }).sort((a, b) => b.value - a.value);
  const set = (id: string, k: "i" | "p", v: number) =>
    update((x) => ({ ...x, pestel: { ...x.pestel, [id]: { ...x.pestel?.[id], [k]: v } } }));
  return (
    <div className="flex flex-col gap-6">
      <Decide>
        o fator com mais peso é «{fx[0]!.t}». {fx[0]!.a}
      </Decide>
      <Panel>
        <h2 className="text-xl">Pressão por dimensão</h2>
        <p className="text-sm text-muted-foreground">
          Média de impacto vezes probabilidade, em 25.
        </p>
        <div className="mt-3">
          <HBars
            items={dim.map((d) => ({
              label: d.label,
              value: d.value,
              text: d.value.toLocaleString("pt-PT", { maximumFractionDigits: 1 }),
            }))}
            max={25}
          />
        </div>
      </Panel>
      <Panel className="divide-y">
        {fx.map((f) => (
          <div key={f.id} className="grid gap-3 py-3 md:grid-cols-[minmax(0,1fr)_200px]">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">{f.d}</span>
                <b>{f.t}</b>
                <StatusPill tone={f.k === "o" ? "pass" : "warn"}>
                  {f.k === "o" ? "Oportunidade" : "Ameaça"}
                </StatusPill>
              </div>
              <p className="text-sm">{f.f}</p>
              <p className="text-sm">
                <b>Decisão:</b> {f.a}
              </p>
              <Srcs list={f.src} />
            </div>
            <div className="flex flex-col gap-1">
              <Range
                id={`pi-${f.id}`}
                label="Impacto"
                value={f.i}
                onChange={(v) => set(f.id, "i", v)}
              />
              <Range
                id={`pp-${f.id}`}
                label="Probabil."
                value={f.p}
                onChange={(v) => set(f.id, "p", v)}
              />
            </div>
          </div>
        ))}
      </Panel>
    </div>
  );
}

function SwotView({ s, update }: { s: BiSettings; update: Upd }) {
  const tows = rankTows(s.swotW, s.swotOff);
  const block = (q: "S" | "W" | "O" | "T", name: string) => (
    <Panel key={q} className="flex flex-col gap-2">
      <h3 className="text-lg">{name}</h3>
      {SWOT[q].map((i) => {
        const on = !s.swotOff?.[i.id];
        const w = s.swotW?.[i.id] ?? i.w;
        return (
          <div
            key={i.id}
            className={`grid gap-2 border-t pt-2 sm:grid-cols-[minmax(0,1fr)_170px] ${on ? "" : "opacity-50"}`}
          >
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={on}
                onChange={(e) =>
                  update((p) => ({ ...p, swotOff: { ...p.swotOff, [i.id]: !e.target.checked } }))
                }
                className="mt-1 accent-[var(--brand-accent)]"
              />
              <span>
                <b>{i.id}</b> {i.t}
              </span>
            </label>
            <Range
              id={`sw-${i.id}`}
              label="Peso"
              value={w}
              onChange={(v) => update((p) => ({ ...p, swotW: { ...p.swotW, [i.id]: v } }))}
            />
          </div>
        );
      })}
    </Panel>
  );
  return (
    <div className="flex flex-col gap-6">
      <Decide>
        a estratégia com mais prioridade é «{tows[0]!.t}». {tows[0]!.d}
      </Decide>
      <p className="text-sm text-muted-foreground">
        Desmarca o que não for verdade e ajusta os pesos. A TOWS recalcula.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {block("S", "Forças")}
        {block("W", "Fraquezas")}
        {block("O", "Oportunidades")}
        {block("T", "Ameaças")}
      </div>
      <h2 className="text-2xl">Matriz TOWS</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {(
          [
            ["SO", "Usar forças em oportunidades"],
            ["WO", "Superar fraquezas com oportunidades"],
            ["ST", "Usar forças contra ameaças"],
            ["WT", "Reduzir fraquezas e evitar ameaças"],
          ] as const
        ).map(([q, l]) => (
          <Panel key={q} className="flex flex-col gap-3">
            <h3 className="text-lg">
              {q}: {l}
            </h3>
            {tows
              .filter((t) => t.q === q)
              .map((t) => (
                <div key={t.id}>
                  <div className="flex items-center justify-between gap-2">
                    <b>{t.t}</b>
                    {t.susp ? (
                      <StatusPill tone="none">Suspensa</StatusPill>
                    ) : (
                      <StatusPill tone={t.score >= 75 ? "fail" : t.score >= 55 ? "warn" : "info"}>
                        Prioridade {t.score}
                      </StatusPill>
                    )}
                  </div>
                  <p className="text-sm">{t.d}</p>
                  <p className="text-xs text-muted-foreground">Liga {t.l.join(", ")}</p>
                </div>
              ))}
          </Panel>
        ))}
      </div>
    </div>
  );
}

function Bcg({
  rows,
  cut,
  setCut,
}: {
  rows: CategoryRow[];
  cut: number;
  setCut: (v: number) => void;
}) {
  const W = 640,
    H = 360,
    L = 52,
    R = 16,
    T = 16,
    B = 44;
  const gMin = -1,
    gMax = 2;
  const X = (s: number) => L + (1 - Math.min(1, Math.max(0, s))) * (W - L - R);
  const Y = (g: number | null) =>
    T + ((gMax - Math.min(gMax, Math.max(gMin, g ?? 0))) / (gMax - gMin)) * (H - T - B);
  const color: Record<string, string> = {
    star: "#2F5A3D",
    q: "#B8770A",
    cow: "#5a8fa3",
    dog: "#8E2626",
  };
  const maxP = Math.max(1, ...rows.map((r) => r.products));
  const enough = rows.filter((r) => r.enough);
  return (
    <div className="flex flex-col gap-6">
      <Decide>
        {enough.length
          ? rows
              .filter((r) => r.enough)
              .map((r) => `${r.category}: ${QUAD[r.q].action.toLowerCase()}`)
              .slice(0, 3)
              .join(" ")
          : "ainda há poucas visitas e vendas por categoria para decidir com a matriz. Usa-a como mapa e volta a olhar quando cada categoria tiver 20 visitas em 60 dias."}
      </Decide>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel>
          <h2 className="text-xl">Portefólio de categorias</h2>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label="Matriz BCG das categorias"
            className="mt-2 block h-auto w-full"
          >
            <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="var(--muted)" />
            <line
              x1={X(0.5)}
              x2={X(0.5)}
              y1={T}
              y2={H - B}
              stroke="var(--border)"
              strokeWidth={2}
            />
            <line
              x1={L}
              x2={W - R}
              y1={Y(cut / 100)}
              y2={Y(cut / 100)}
              stroke="var(--border)"
              strokeWidth={2}
            />
            {[
              ["Estrelas", L + 8, T + 16, "start"],
              ["Interrogações", W - R - 8, T + 16, "end"],
              ["Vacas leiteiras", L + 8, H - B - 8, "start"],
              ["Cães", W - R - 8, H - B - 8, "end"],
            ].map(([t, x, y, a]) => (
              <text
                key={t as string}
                x={x as number}
                y={y as number}
                textAnchor={a as "start" | "end"}
                className="fill-foreground text-[12px] font-semibold"
              >
                {t}
              </text>
            ))}
            {[-1, 0, 1, 2].map((g) => (
              <text
                key={g}
                x={L - 6}
                y={Y(g) + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[11px]"
              >
                {g * 100}%
              </text>
            ))}
            <text
              x={(L + W - R) / 2}
              y={H - 8}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              Quota relativa face à maior categoria (maior à esquerda)
            </text>
            <text x={L} y={H - 26} className="fill-muted-foreground text-[11px]">
              100%
            </text>
            <text
              x={W - R}
              y={H - 26}
              textAnchor="end"
              className="fill-muted-foreground text-[11px]"
            >
              0%
            </text>
            {rows.map((r) => (
              <g key={r.category}>
                <circle
                  cx={X(r.relShare)}
                  cy={Y(r.growth)}
                  r={8 + (r.products / maxP) * 18}
                  fill={color[r.q]}
                  fillOpacity={r.enough ? 0.35 : 0.12}
                  stroke={color[r.q]}
                  strokeWidth={2}
                  strokeDasharray={r.enough ? undefined : "4 3"}
                >
                  <title>{`${r.category}: crescimento ${pc(r.growth)}, quota relativa ${pc(r.relShare)}, ${r.products} produtos`}</title>
                </circle>
                <text
                  x={X(r.relShare)}
                  y={Y(r.growth) + 4}
                  textAnchor="middle"
                  className="fill-foreground text-[11px] font-semibold"
                >
                  {r.category}
                </text>
              </g>
            ))}
          </svg>
          <p className="mt-2 text-xs text-muted-foreground">
            Crescimento: visitas dos últimos 30 dias face aos 30 anteriores. Quota: receita (ou
            visitas, sem vendas) face à maior categoria. Tamanho: número de produtos. Tracejado:
            dados insuficientes.
          </p>
        </Panel>
        <Panel className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold" htmlFor="bcg-cut">
            Limiar de crescimento alto (%)
            <input
              id="bcg-cut"
              type="number"
              step={5}
              value={cut}
              onChange={(e) => setCut(Number(e.target.value) || 0)}
              className="w-28 rounded-sm border bg-background px-2 py-1 font-normal"
            />
          </label>
          {(["star", "q", "cow", "dog"] as const).map((k) => (
            <div key={k}>
              <StatusPill tone={QUAD[k].tone}>{QUAD[k].label}</StatusPill>
              <p className="mt-1 text-sm">{QUAD[k].action}</p>
            </div>
          ))}
        </Panel>
      </div>
      <div className="overflow-x-auto rounded-sm border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              {[
                "Categoria",
                "Produtos",
                "Visitas 30 d",
                "Crescimento",
                "Receita",
                "Quota relativa",
                "Margem média",
                "Quadrante",
              ].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.category} className="border-t">
                <td className="px-3 py-2 font-semibold">{r.category}</td>
                <td className="num px-3 py-2">{r.products}</td>
                <td className="num px-3 py-2">{r.views}</td>
                <td className="num px-3 py-2">{pc(r.growth)}</td>
                <td className="num px-3 py-2">{euro(r.revenue)}</td>
                <td className="num px-3 py-2">{pc(r.relShare)}</td>
                <td className="num px-3 py-2">{pc(r.margin)}</td>
                <td className="px-3 py-2">
                  {r.enough ? (
                    <StatusPill tone={QUAD[r.q].tone}>{QUAD[r.q].label}</StatusPill>
                  ) : (
                    <StatusPill tone="none">Poucos dados</StatusPill>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Segmentacao({ seg, s }: { seg: Seg; s: BiSettings }) {
  const age = ageRank(s.age);
  return (
    <div className="flex flex-col gap-6">
      <Decide>
        segmento de partida: {age[0]!.label} e {age[1]!.label} anos, que procuram estilo clássico
        entre 30 e 90 €.{" "}
        {seg.customers
          ? `Tens ${seg.customers} clientes reais para validar.`
          : "Valida com as primeiras vendas."}
      </Decide>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel>
          <h2 className="text-xl">Catálogo por público</h2>
          <div className="mt-3">
            <HBars items={seg.gender.map((g) => ({ label: g.label, value: g.v }))} />
          </div>
        </Panel>
        <Panel>
          <h2 className="text-xl">Catálogo por faixa de preço</h2>
          <div className="mt-3">
            <HBars items={seg.bands.map((b) => ({ label: b.label, value: b.v }))} />
          </div>
        </Panel>
      </div>
      <Panel>
        <h2 className="text-xl">Clientes por segmento</h2>
        {seg.segments.length ? (
          <div className="mt-3">
            <HBars
              items={seg.segments.map((x) => ({
                label: x.label,
                value: x.n,
                text: `${x.n} · ${euro(x.ltv)}`,
              }))}
            />
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            Ainda sem clientes reais. Os segmentos aparecem quando os definires em Clientes.
          </p>
        )}
        <p className="mt-3 text-sm">
          Consentimento para marketing: <b className="num">{seg.consent}</b> de{" "}
          <b className="num">{seg.customers}</b> clientes.
        </p>
      </Panel>
      <p className="text-xs text-muted-foreground">
        A loja não regista a idade dos clientes. A segmentação etária vem do mercado e das tuas
        ponderações em <b>Idade e política</b>; nos anúncios, as plataformas mostram a idade de quem
        converte.
      </p>
    </div>
  );
}

function Comportamento({ beh }: { beh: Beh }) {
  const steps = beh.funnel;
  const drop = steps.slice(1).map((x, i) => ({
    from: steps[i]!.label,
    to: x.label,
    rate: steps[i]!.v ? x.v / steps[i]!.v : null,
  }));
  const worst = drop.filter((d) => d.rate != null).sort((a, b) => a.rate! - b.rate!)[0];
  const label = (k: string) => CHANNEL_INFO[k as ChannelKey]?.label ?? k;
  return (
    <div className="flex flex-col gap-6">
      <Decide>
        {beh.sessions
          ? worst
            ? `a maior perda está entre «${worst.from}» e «${worst.to}» (${pc(worst.rate)} passam). Melhora esse passo primeiro.`
            : "ainda sem passos suficientes para comparar."
          : "ainda sem visitas registadas nos últimos 60 dias."}
      </Decide>
      <Panel>
        <TechLabel>Funil · 60 dias</TechLabel>
        <h2 className="mt-1 text-xl">Funil de compra</h2>
        <div className="mt-4">
          <FunnelChart steps={steps} />
        </div>
      </Panel>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel>
          <TechLabel>Dispositivo</TechLabel>
          <h2 className="mt-1 text-xl">Sessões por dispositivo</h2>
          <div className="mt-4">
            <MeterList
              items={beh.devices.map((x) => ({
                label: x.k,
                value: x.n,
                note: `${pc(x.rate)} compram`,
              }))}
            />
          </div>
        </Panel>
        <Panel>
          <TechLabel>Origem</TechLabel>
          <h2 className="mt-1 text-xl">Sessões por canal</h2>
          <div className="mt-4">
            <MeterList
              items={beh.channels.map((x) => ({
                label: label(x.k),
                value: x.n,
                note: `${pc(x.rate)} compram`,
              }))}
            />
          </div>
        </Panel>
      </div>
      <p className="text-sm">
        Detalhe por página, percurso e campanha em{" "}
        <Link to="/admin/traffic" className="underline underline-offset-4">
          Tráfego
        </Link>
        .
      </p>
    </div>
  );
}

function Concorrencia() {
  return (
    <div className="flex flex-col gap-6">
      <Decide>
        não competir com as plataformas em preço. O espaço livre é estilo clássico curado, conjuntos
        completos e entrega a partir da Europa, entre 30 e 90 €.
      </Decide>
      <div className="overflow-x-auto rounded-sm border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              {["Concorrente", "Perfil", "Força", "Espaço para a Pallessiani"].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPETITORS.map((c) => (
              <tr key={c.n} className="border-t align-top">
                <td className="px-3 py-2 font-semibold">{c.n}</td>
                <td className="px-3 py-2">{c.p}</td>
                <td className="px-3 py-2">{c.f}</td>
                <td className="px-3 py-2">{c.g}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Leitura pública e nossa; as vendas das plataformas vêm de <Src k="ecdb" />. Atualiza à
        medida que vires em que lojas os clientes comparam.
      </p>
    </div>
  );
}

function Estrategico({ s }: { s: BiSettings }) {
  const [a, b] = ageRank(s.age);
  const span = `${a!.label} ou ${b!.label}`;
  const mix: [string, string][] = [
    [
      "Produto",
      "Peças clássicas por tipo e material, conjuntos completos e Shop the look; só fotografias aprovadas.",
    ],
    [
      "Preço",
      "Entre 30 e 90 € na maioria; margem mínima de 30% depois da taxa de 3 € em artigos de fora da UE.",
    ],
    [
      "Distribuição",
      "Loja própria; envio de fornecedores com armazém europeu sempre que possível; ponto de recolha.",
    ],
    [
      "Comunicação",
      "Instagram com conjuntos e flat-lay, anúncios Meta e Google com orçamento fixo, email só com consentimento.",
    ],
  ];
  return (
    <div className="flex flex-col gap-6">
      <Panel className="relative overflow-hidden bg-gradient-to-br from-[var(--brand-accent)]/15 via-transparent to-transparent">
        <TechLabel className="text-brand">Posicionamento</TechLabel>
        <p className="mt-2 font-display text-2xl">
          Para quem tem {span} anos e quer vestir bem sem pensar muito, a Pallessiani escolhe
          conjuntos clássicos completos, prontos a comprar de uma vez.
        </p>
      </Panel>
      <div className="overflow-x-auto rounded-sm border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-semibold">Marketing mix</th>
              <th className="px-3 py-2 font-semibold">Decisão</th>
            </tr>
          </thead>
          <tbody>
            {mix.map(([p, t]) => (
              <tr key={p} className="border-t align-top">
                <td className="px-3 py-2 font-semibold">{p}</td>
                <td className="px-3 py-2">{t}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">
        O marketing estratégico junta-se ainda nas páginas Mercado, PESTEL, SWOT e TOWS, Matriz BCG,
        Segmentação e Concorrência.
      </p>
    </div>
  );
}

function Operacional({ camp, beh }: { camp: Camp; beh: Beh }) {
  const orders = beh.funnel[4]!.v;
  return (
    <div className="flex flex-col gap-6">
      <Decide>
        {camp.linked
          ? camp.roas != null && camp.roas < 3
            ? "o retorno está abaixo de 3 vezes o investimento: corta os canais com pior custo por venda."
            : "mantém os canais com retorno acima de 3 vezes e testa um novo com orçamento pequeno."
          : "liga pelo menos uma conta de anúncios antes de investir mais, para medir custo por venda."}
      </Decide>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Big v={euro(camp.spend)} l="Investimento registado em anúncios" />
        <Big v={euro(camp.rev)} l="Receita atribuída aos anúncios" />
        <Big
          v={
            camp.roas == null
              ? "sem dados"
              : `${camp.roas.toLocaleString("pt-PT", { maximumFractionDigits: 1 })}×`
          }
          l="Retorno sobre o investimento"
        />
        <Big v={orders} l="Encomendas registadas no tráfego, 60 dias" />
      </div>
      <div className="overflow-x-auto rounded-sm border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              {[
                "Canal",
                "Integração",
                "Gasto",
                "Cliques",
                "Conversões",
                "Custo por conversão",
                "Retorno",
              ].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {camp.rows.length ? (
              camp.rows.map((r) => (
                <tr key={r.name} className="border-t">
                  <td className="px-3 py-2 font-semibold">{r.name}</td>
                  <td className="px-3 py-2">
                    {r.linked ? (
                      <StatusPill tone="pass">Ligado</StatusPill>
                    ) : (
                      <StatusPill tone="none">Não ligado</StatusPill>
                    )}
                  </td>
                  <td className="num px-3 py-2">{euro(r.spend)}</td>
                  <td className="num px-3 py-2">{r.clicks}</td>
                  <td className="num px-3 py-2">{r.conv}</td>
                  <td className="num px-3 py-2">{r.cpa == null ? "sem dados" : euro(r.cpa)}</td>
                  <td className="num px-3 py-2">
                    {r.roas == null
                      ? "sem dados"
                      : `${r.roas.toLocaleString("pt-PT", { maximumFractionDigits: 1 })}×`}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-muted-foreground">
                  Sem canais reais registados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        Gerir contas e orçamentos em{" "}
        <Link to="/admin/channels" className="underline underline-offset-4">
          Canais e anúncios
        </Link>
        .
      </p>
    </div>
  );
}
