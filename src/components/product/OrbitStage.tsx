import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/photos";
import type { VariantPhoto } from "@/lib/variants";
import { cn } from "@/lib/utils";
import { takeOpening } from "./opening";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Fotografias montadas de cada lado da que se vê. */
const REACH = 2;
/** Mola: chega ao destino em cerca de meio segundo, quase sem passar dele. */
const STIFFNESS = 150;
const DAMPING = 23;
/** Arrastar esta fração da largura do palco passa uma fotografia. */
const DRAG_STEP = 0.42;

/**
 * Lugar de uma fotografia no arco. t = distância à que está ao centro: 0 ao centro e em grande;
 * as seguintes sobem para a direita e as anteriores descem para a esquerda, cada vez mais pequenas.
 * spread vai de 0 (todas escondidas atrás da principal) a 1 (arco aberto).
 */
export function orbitStyle(t: number, spread = 1, blur = 0) {
  const d = Math.abs(t);
  const side = Math.sign(t);
  const x = side * 35 * Math.pow(d, 0.72) * spread;
  const y = -side * 35 * Math.pow(d, 0.85) * spread;
  const scale = 1 / (1 + 2.3 * Math.pow(d, 1.15));
  const opacity =
    d <= 1 ? 1 - (1 - spread) * Math.min(1, d) : Math.max(0, 1 - (d - 1) / 0.9) * spread;
  return {
    transform: `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0) rotate(${(-9 * side * Math.min(d, 1.6)).toFixed(2)}deg) scale(${scale.toFixed(4)})`,
    opacity: opacity.toFixed(3),
    // As pequenas por cima: o fundo branco de uma fotografia grande tapava-as.
    zIndex: String(10 + Math.round(Math.min(d, 2) * 6)),
    filter: blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : "none",
    visibility: opacity < 0.01 ? ("hidden" as const) : ("visible" as const),
  };
}

/**
 * Palco com as fotografias num arco. Ao trocar de cor, todas deslizam pelo arco até a escolhida ficar
 * ao centro, com um desfoque proporcional à velocidade. Também se arrasta com o rato ou com o dedo.
 * A posição é escrita diretamente nos elementos, sem voltar a desenhar o React a cada fotograma.
 */
export function OrbitStage({
  photos,
  index,
  onIndex,
  label,
  zoom,
  eager,
  opens,
}: {
  photos: VariantPhoto[];
  index: number;
  onIndex: (index: number) => void;
  label: string;
  zoom: boolean;
  eager?: boolean | undefined;
  /** Vista rápida: a fotografia cresce a partir do cartão em que se clicou. */
  opens?: boolean | undefined;
}) {
  const n = photos.length;
  const root = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<number, HTMLElement>());
  const [first] = useState(index);
  const motion = useRef({ pos: index, v: 0, spread: opens ? 0 : 1, target: index, frame: 0 });
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [loaded, setLoaded] = useState<Record<string, true>>({});
  // As fotografias já vistas ficam montadas, para voltar atrás sem piscar.
  const [seen, setSeen] = useState<ReadonlySet<number>>(() => around(index, n));
  if (![...around(index, n)].every((i) => seen.has(i)))
    setSeen(new Set([...seen, ...around(index, n)]));

  const paint = useCallback(() => {
    const m = motion.current;
    const blur = Math.min(9, Math.max(0, Math.abs(m.v) - 0.6) * 1.5);
    for (const [i, el] of items.current)
      Object.assign(el.style, orbitStyle(i - m.pos, m.spread, blur));
  }, []);

  const glide = useCallback(() => {
    const m = motion.current;
    cancelAnimationFrame(m.frame);
    if (prefersReducedMotion()) {
      Object.assign(m, { pos: m.target, v: 0, spread: 1 });
      paint();
      return;
    }
    let last = performance.now();
    const tick = (now: number) => {
      let left = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      // Passos curtos e iguais: o movimento é o mesmo a 60 ou a 120 Hz.
      while (left > 0) {
        const dt = Math.min(left, 1 / 240);
        m.v += (STIFFNESS * (m.target - m.pos) - DAMPING * m.v) * dt;
        m.pos += m.v * dt;
        m.spread += (1 - m.spread) * Math.min(1, dt * 6);
        left -= dt;
      }
      if (Math.abs(m.target - m.pos) < 0.001 && Math.abs(m.v) < 0.01 && m.spread > 0.998) {
        Object.assign(m, { pos: m.target, v: 0, spread: 1 });
        paint();
        return;
      }
      paint();
      m.frame = requestAnimationFrame(tick);
    };
    m.frame = requestAnimationFrame(tick);
  }, [paint]);

  // Fotografias acabadas de montar entram logo no lugar certo do arco.
  useBeforePaint(paint);

  useEffect(() => {
    const m = motion.current;
    m.target = index;
    if (m.pos !== index || m.spread < 1) glide();
  }, [index, glide]);
  useEffect(() => {
    const m = motion.current;
    return () => cancelAnimationFrame(m.frame);
  }, []);

  useBeforePaint(() => {
    if (!opens) return;
    const el = root.current;
    const from = takeOpening();
    if (!el?.animate || !from || prefersReducedMotion()) return;
    const to = el.getBoundingClientRect();
    const scale = Math.min(from.width / to.width, from.height / to.height);
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    el.animate(
      [{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: "none" }],
      { duration: 620, easing: "cubic-bezier(0.2, 0.85, 0.25, 1)" },
    );
    // Só ao abrir.
  }, []);

  // Arrastar: o arco segue o dedo e, ao largar, encaixa na fotografia mais próxima.
  const drag = useRef<{ x: number; y: number; pos: number; on: boolean; id: number } | null>(null);
  const width = () => root.current?.clientWidth || 1;
  const release = (cancelled: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    const m = motion.current;
    const moved = m.pos - d.pos;
    const next = cancelled
      ? index
      : clamp(
          Math.abs(moved) < 0.18
            ? index
            : moved > 0
              ? Math.max(index + 1, Math.round(m.pos))
              : Math.min(index - 1, Math.round(m.pos)),
          0,
          n - 1,
        );
    m.target = next;
    glide();
    if (next !== index) onIndex(next);
  };

  // Deslizar com dois dedos no trackpad passa uma fotografia de cada vez.
  const step = useRef((_: 1 | -1) => {});
  useEffect(() => {
    step.current = (d) => {
      const next = clamp(index + d, 0, n - 1);
      if (next !== index) onIndex(next);
    };
  });
  useEffect(() => {
    const el = root.current;
    if (!el || n < 2) return;
    let sum = 0;
    let quiet = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      const now = performance.now();
      if (now < quiet) return;
      sum += e.deltaX;
      if (Math.abs(sum) < 50) return;
      step.current(sum > 0 ? 1 : -1);
      sum = 0;
      quiet = now + 420;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [n]);

  const current = photos[index];
  const waiting = current && !loaded[current.src] && !failed[current.src];
  return (
    <div
      ref={root}
      className={cn(
        "absolute inset-0",
        opens && "max-lg:top-10",
        n > 1 && !zoom && "cursor-grab active:cursor-grabbing",
      )}
      onPointerDown={(e) => {
        if (zoom || n < 2 || e.button !== 0) return;
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          pos: motion.current.pos,
          on: false,
          id: e.pointerId,
        };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const dx = e.clientX - d.x;
        if (!d.on) {
          if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
          d.on = true;
          cancelAnimationFrame(motion.current.frame);
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }
        const m = motion.current;
        Object.assign(m, { v: 0, spread: 1 });
        m.pos = clamp(d.pos - dx / (width() * DRAG_STEP), -0.3, n - 0.7);
        paint();
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (d && !d.on) {
          // Clique simples numa das que estão ao lado: passa para o centro.
          const i = Number(
            (e.target as HTMLElement).closest<HTMLElement>("[data-photo]")?.dataset["photo"],
          );
          if (Number.isInteger(i) && i !== index) onIndex(i);
        }
        release(false);
      }}
      onPointerCancel={() => release(true)}
    >
      {photos.map((x, i) => {
        if (!seen.has(i)) return null;
        const on = i === index;
        return (
          <div
            key={x.src}
            ref={(el) => {
              if (el) items.current.set(i, el);
              else items.current.delete(i);
            }}
            aria-hidden={on ? undefined : true}
            className="pointer-events-none absolute inset-0 will-change-transform"
            style={orbitStyle(i - first, opens ? 0 : 1)}
          >
            {!failed[x.src] && (
              <img
                data-photo={i}
                src={x.src}
                alt={on ? label : ""}
                draggable={false}
                loading={eager ? "eager" : "lazy"}
                fetchPriority={eager && on ? "high" : "auto"}
                // O ref apanha o que carregou ou falhou antes de a página ficar ativa.
                ref={(img) => {
                  if (!img?.complete || loaded[x.src]) return;
                  if (img.naturalWidth) setLoaded((s) => ({ ...s, [x.src]: true }));
                  else setFailed((s) => ({ ...s, [x.src]: true }));
                }}
                onLoad={() => setLoaded((s) => (s[x.src] ? s : { ...s, [x.src]: true }))}
                onError={() => setFailed((s) => ({ ...s, [x.src]: true }))}
                // Com fundo próprio, fica mais pequena quando há outras à volta, para não se taparem.
                className={cn(
                  "pointer-events-auto absolute inset-0 m-auto max-h-full max-w-full select-none",
                  x.cutout
                    ? "h-full w-full object-contain p-[7%]"
                    : cn("rounded-[2px] object-contain", n > 1 && "max-h-[74%] max-w-[74%]"),
                )}
                style={{
                  ...(x.cutout ? { filter: "drop-shadow(0 18px 18px rgb(0 0 0 / 0.16))" } : {}),
                  ...(on && zoom
                    ? { scale: "2.2", transformOrigin: "var(--zx, 50%) var(--zy, 50%)" }
                    : {}),
                }}
              />
            )}
          </div>
        );
      })}
      {waiting && (
        <span aria-hidden className="stage-loading absolute inset-x-[30%] bottom-3 z-30 h-px" />
      )}
      {current && failed[current.src] && (
        <p
          role="status"
          className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground"
        >
          Não foi possível carregar esta fotografia.
        </p>
      )}
    </div>
  );
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function around(index: number, n: number): ReadonlySet<number> {
  const out = new Set<number>();
  for (let i = Math.max(0, index - REACH); i <= Math.min(n - 1, index + REACH); i++) out.add(i);
  return out;
}
