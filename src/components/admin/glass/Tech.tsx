import { motion, useReducedMotion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Peças "técnicas" do sistema de vidro, para páginas de análise (Business Intelligence):
// faixa de indicadores, separadores segmentados, anel de progresso, sinais de estado e funil.

export type Signal = "pass" | "fail" | "warn" | "info" | "none";

const SIGNAL_COLOR: Record<Signal, string> = {
  pass: "var(--success)",
  fail: "var(--destructive)",
  warn: "var(--warning)",
  info: "var(--brand-accent)",
  none: "var(--muted-foreground)",
};

/** Ponto de estado com halo (cor + texto ao lado, nunca só cor). */
export function SignalDot({ tone, className }: { tone: Signal; className?: string }) {
  const c = SIGNAL_COLOR[tone];
  return (
    <span
      aria-hidden
      className={cn("inline-block h-2 w-2 shrink-0 rounded-full", className)}
      style={{ background: c, boxShadow: `0 0 0 3px color-mix(in srgb, ${c} 22%, transparent)` }}
    />
  );
}

/** Rótulo técnico: monoespaçado, pequeno, em maiúsculas. */
export function TechLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-muted-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Faixa de indicadores no cabeçalho: ícone, valor e legenda curta. */
export function StatStrip({
  items,
}: {
  items: { icon: LucideIcon; value: ReactNode; label: string; tone?: Signal }[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(({ icon: Icon, value, label, tone }) => (
        <div
          key={label}
          className="glass flex min-w-[150px] flex-1 items-center gap-3 rounded-2xl px-3.5 py-2.5 sm:flex-none"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.06]">
            <Icon className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="num flex items-center gap-1.5 text-[15px] font-semibold leading-tight">
              {tone && <SignalDot tone={tone} />}
              {value}
            </span>
            <span className="block truncate text-[11px] leading-tight text-muted-foreground">
              {label}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Separadores segmentados em pílula de vidro, com indicador que desliza. */
export function SegmentedTabs<T extends string>({
  groups,
  value,
  onChange,
  id,
  label,
}: {
  groups: { group: string; items: readonly (readonly [T, string])[] }[];
  value: T;
  onChange: (v: T) => void;
  id: string;
  label: string;
}) {
  const reduce = useReducedMotion();
  return (
    <nav aria-label={label} className="no-scrollbar -mx-1 overflow-x-auto px-1">
      <div className="glass inline-flex min-w-max items-center gap-1 rounded-full p-1">
        {groups.map((g, gi) => (
          <div key={g.group} className="flex items-center gap-1">
            {gi > 0 && <span aria-hidden className="mx-1 h-5 w-px bg-white/10" />}
            <span className="sr-only">{g.group}</span>
            {g.items.map(([k, l]) => {
              const on = k === value;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => onChange(k)}
                  aria-pressed={on}
                  className={cn(
                    "relative whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] transition-colors",
                    on ? "text-brand-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {on && (
                    <motion.span
                      layoutId={`${id}-pill`}
                      transition={
                        reduce ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 38 }
                      }
                      className="absolute inset-0 rounded-full bg-brand shadow-[0_6px_18px_-6px_var(--brand-accent)]"
                    />
                  )}
                  <span className="relative">{l}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </nav>
  );
}

/** Anel de progresso (0–1) com valor ao centro. */
export function RingGauge({
  value,
  size = 112,
  stroke = 9,
  label,
  center,
  tone = "info",
}: {
  value: number;
  size?: number;
  stroke?: number;
  label: string;
  center: ReactNode;
  tone?: Signal;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgb(255 255 255 / 0.08)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={SIGNAL_COLOR[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
          style={{ filter: `drop-shadow(0 0 6px ${SIGNAL_COLOR[tone]})` }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{center}</div>
    </div>
  );
}

/** Funil técnico: barras por passo e a taxa de passagem entre passos. */
export function FunnelChart({ steps }: { steps: { label: string; v: number }[] }) {
  const max = Math.max(1, ...steps.map((s) => s.v));
  const pct = (a: number, b: number) =>
    b ? `${Math.round((a / b) * 100).toLocaleString("pt-PT")}%` : "—";
  return (
    <ol className="flex flex-col gap-1.5">
      {steps.map((s, i) => {
        const prev = steps[i - 1];
        return (
          <li key={s.label} className="flex flex-col gap-1.5">
            {prev && (
              <div className="flex items-center gap-2 pl-1">
                <span aria-hidden className="h-3 w-px bg-white/15" />
                <TechLabel className="text-[10px]">
                  passam {pct(s.v, prev.v)} · perdem {(prev.v - s.v).toLocaleString("pt-PT")}
                </TechLabel>
              </div>
            )}
            <div className="grid grid-cols-[minmax(110px,170px)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <span className="truncate">{s.label}</span>
              <div className="relative h-7 overflow-hidden rounded-lg bg-white/[0.05]">
                <div
                  className="h-full rounded-lg bg-gradient-to-r from-[var(--brand-accent)]/35 to-[var(--brand-accent)]/80 transition-[width] duration-700"
                  style={{ width: `${Math.max(s.v > 0 ? 1.5 : 0, (s.v / max) * 100)}%` }}
                />
              </div>
              <span className="num w-24 text-right">
                <b>{s.v.toLocaleString("pt-PT")}</b>{" "}
                <span className="text-xs text-muted-foreground">{pct(s.v, steps[0]!.v)}</span>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Barras horizontais técnicas com valor e taxa secundária. */
export function MeterList({ items }: { items: { label: string; value: number; note?: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((t, i) => t + i.value, 0) || 1;
  return (
    <ul className="flex flex-col gap-3">
      {items.map((i) => (
        <li key={i.label} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{i.label}</span>
            <span className="num shrink-0 text-xs text-muted-foreground">
              <b className="text-sm text-foreground">{i.value.toLocaleString("pt-PT")}</b> ·{" "}
              {Math.round((i.value / total) * 100)}%{i.note ? ` · ${i.note}` : ""}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-brand transition-[width] duration-700"
              style={{ width: `${(i.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
