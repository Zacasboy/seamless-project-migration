import { useState } from "react";
import { CHANNEL_INFO, type ChannelKey } from "@/lib/attribution";

type Day = { date: string; counts: Partial<Record<ChannelKey, number>>; total: number };

/**
 * Visitas por dia, empilhadas por canal. Com um canal em foco, mostra só esse.
 * Passar o rato (ou tocar) num dia mostra o detalhe desse dia.
 */
export function TrafficChart({ data, channels, focus }: { data: Day[]; channels: ChannelKey[]; focus: ChannelKey | null }) {
  const shown = focus ? [focus] : channels;
  const value = (d: Day) => shown.reduce((t, c) => t + (d.counts[c] ?? 0), 0);
  const max = Math.max(1, ...data.map(value));
  const [hover, setHover] = useState<number | null>(null);
  const H = 180;
  const ticks = [0, Math.ceil(max / 2), max];
  const step = data.length > 31 ? 7 : data.length > 10 ? 3 : 1;
  const sel = hover !== null ? data[hover] : null;

  return (
    <div>
      <div className="flex gap-2">
        {/* Eixo vertical */}
        <div className="relative w-8 shrink-0 text-right text-[11px] text-muted-foreground" style={{ height: H }} aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="num absolute right-0 -translate-y-1/2" style={{ top: H - (t / max) * H }}>
              {t}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-0" aria-hidden>
            {ticks.map((t) => (
              <div key={t} className="absolute inset-x-0 border-t border-dashed border-border" style={{ top: H - (t / max) * H }} />
            ))}
          </div>
          <div
            role="img"
            aria-label={`Visitas por dia${focus ? ` de ${CHANNEL_INFO[focus].label}` : ""}: ${data.map((d) => `${d.date} ${value(d)}`).join(", ")}`}
            className="relative flex items-end gap-[2px]"
            style={{ height: H }}
            onMouseLeave={() => setHover(null)}
          >
            {data.map((d, i) => (
              <button
                type="button"
                key={d.date}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onClick={() => setHover(i)}
                aria-label={`${d.date}: ${value(d)} visitas`}
                className={`flex h-full min-w-0 flex-1 flex-col-reverse outline-none focus-visible:ring-2 focus-visible:ring-foreground ${hover === i ? "opacity-100" : hover !== null ? "opacity-60" : ""}`}
              >
                {shown.map((c) => {
                  const n = d.counts[c] ?? 0;
                  return n ? (
                    <span key={c} className="block w-full" style={{ height: `${(n / max) * 100}%`, background: CHANNEL_INFO[c].color }} />
                  ) : null;
                })}
              </button>
            ))}
          </div>
          <div className="mt-1 flex gap-[2px] text-[10px] text-muted-foreground" aria-hidden>
            {data.map((d, i) => (
              <span key={d.date} className="num min-w-0 flex-1 text-center">
                {i % step === 0 ? d.date.slice(8) : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-2 min-h-5 text-sm" role="status" aria-live="polite">
        {sel ? (
          <>
            <span className="num font-medium">{new Date(sel.date).toLocaleDateString("pt-PT", { weekday: "short", day: "numeric", month: "short" })}</span>
            {" · "}
            <span className="num">{value(sel)}</span> visitas
            {!focus &&
              shown
                .filter((c) => sel.counts[c])
                .map((c) => (
                  <span key={c} className="ml-3 inline-flex items-center gap-1 text-muted-foreground">
                    <span className="inline-block h-2 w-2" style={{ background: CHANNEL_INFO[c].color }} />
                    {CHANNEL_INFO[c].label} <span className="num">{sel.counts[c]}</span>
                  </span>
                ))}
          </>
        ) : (
          <span className="text-muted-foreground">Passe o rato sobre um dia para ver o detalhe.</span>
        )}
      </p>
    </div>
  );
}
