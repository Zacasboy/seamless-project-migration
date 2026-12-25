import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { photoUrl, showOriginal } from "@/lib/images";
import { prefersReducedMotion } from "@/lib/photos";
import type { VariantPhoto } from "@/lib/variants";
import {
  SAME_VIEW,
  alignTo,
  fitted,
  likeness,
  measure,
  shapeOf,
  type PhotoShape,
} from "@/lib/photo-shape";
import { cn } from "@/lib/utils";
import { takeOpening } from "./opening";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Troca de cor: a fotografia nova aparece no sítio da anterior. */
const SWAP_MS = 340;
/** Espera máxima pela fotografia da cor nova; a anterior fica à vista até lá. */
const SWAP_WAIT_MS = 5000;
/** Cores com a fotografia pronta logo de início. */
const READY_COLORS = 8;
/** Parte do palco que ocupa uma fotografia com fundo próprio quando há outras à volta. */
const SHARE = 0.74;
/** Fotografias montadas de cada lado da que se vê. */
const REACH = 2;
/** Mola: chega ao destino em cerca de meio segundo, quase sem passar dele. */
const STIFFNESS = 150;
const DAMPING = 23;
/** Largura pedida para as fotografias do palco; chega para as ampliar. */
export const STAGE_WIDTH = 1200;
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
    transform: `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`,
    opacity: opacity.toFixed(3),
    // As pequenas por cima: o fundo branco de uma fotografia grande tapava-as.
    zIndex: String(10 + Math.round(Math.min(d, 2) * 6)),
    // Só durante o movimento: parada, a fotografia é desenhada de novo ao tamanho certo, nítida.
    willChange: blur > 0.3 || Math.abs(t - Math.round(t)) > 0.001 ? "transform" : "auto",
    filter: blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : "none",
    visibility: opacity < 0.01 ? ("hidden" as const) : ("visible" as const),
  };
}

/**
 * Palco com as fotografias num arco. Ao trocar de cor, todas deslizam pelo arco até a escolhida ficar
 * ao centro, com um desfoque proporcional à velocidade. Também se arrasta com o rato ou com o dedo.
 * Trocar de cor é diferente (swap): nada se desloca, a cor nova aparece no sítio da anterior.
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
  swap,
}: {
  photos: VariantPhoto[];
  index: number;
  onIndex: (index: number) => void;
  label: string;
  zoom: boolean;
  eager?: boolean | undefined;
  /** Vista rápida: a fotografia cresce a partir do cartão em que se clicou. */
  opens?: boolean | undefined;
  /** A última mudança foi de cor: troca-se no mesmo sítio, sem passar pelo arco. */
  swap?: boolean | undefined;
}) {
  const n = photos.length;
  const root = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<number, HTMLElement>());
  const [first] = useState(index);
  const motion = useRef({ pos: index, v: 0, spread: opens ? 0 : 1, target: index, frame: 0 });
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [loaded, setLoaded] = useState<Record<string, true>>({});
  // As fotografias já vistas ficam montadas, para voltar atrás sem piscar.
  const [seen, setSeen] = useState<ReadonlySet<number>>(
    () => new Set([...around(index, n), ...firstOfEachColor(photos)]),
  );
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

  // Medidas de cada fotografia, para pôr a peça sempre no mesmo sítio.
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [, setMeasured] = useState(0);
  useEffect(() => {
    const el = root.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const ready = (src: string) => {
    setLoaded((s) => (s[src] ? s : { ...s, [src]: true }));
    if (!shapeOf(src))
      void measure(src).then((s) => s && mounted.current && setMeasured((v) => v + 1));
  };

  // Troca de cor: uma cópia do que se via fica por cima e desaparece quando a nova está pronta.
  const ghost = useRef<{ el: HTMLElement; same: boolean; started: boolean } | null>(null);
  const live = useRef<HTMLDivElement>(null);
  const shown = useRef(index);
  const clearGhost = useCallback(() => {
    ghost.current?.el.remove();
    ghost.current = null;
    live.current?.getAnimations?.().forEach((a) => a.cancel());
  }, []);
  useBeforePaint(() => {
    const before = shown.current;
    if (before === index) return;
    shown.current = index;
    const m = motion.current;
    m.target = index;
    clearGhost();
    const layer = live.current;
    if (!swap || prefersReducedMotion() || !layer?.animate) {
      if (swap) Object.assign(m, { pos: index, v: 0, spread: 1 });
      glide();
      return;
    }
    const copy = layer.cloneNode(true) as HTMLElement;
    copy.setAttribute("aria-hidden", "true");
    copy.style.pointerEvents = "none";
    copy.style.zIndex = "2";
    for (const img of copy.querySelectorAll("img")) {
      img.alt = "";
      img.decoding = "sync";
      img.style.scale = "";
      img.removeAttribute("data-photo");
      img.classList.remove("pointer-events-auto");
    }
    layer.after(copy);
    const a = shapeOf(photos[before]?.src ?? "");
    const b = shapeOf(photos[index]?.src ?? "");
    ghost.current = { el: copy, same: !!a && !!b && likeness(a, b) >= SAME_VIEW, started: false };
    cancelAnimationFrame(m.frame);
    Object.assign(m, { pos: index, v: 0, spread: 1 });
    paint();
  }, [index, swap, glide, paint, clearGhost, photos]);

  const src = photos[index]?.src ?? "";
  const settled = !!loaded[src] || !!failed[src];
  useBeforePaint(() => {
    const g = ghost.current;
    const layer = live.current;
    if (!g || g.started || !layer) return;
    const start = () => {
      if (ghost.current !== g || g.started) return;
      g.started = true;
      // A mesma vista: dissolve no sítio. Vistas diferentes: uma sai antes de a outra entrar,
      // para não se verem duas peças sobrepostas.
      const [out, into] = g.same
        ? [
            [{ opacity: 1 }, { opacity: 0 }],
            [{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }],
          ]
        : [
            [{ opacity: 1 }, { opacity: 0, offset: 0.45 }, { opacity: 0 }],
            [{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }],
          ];
      const time = { duration: SWAP_MS, easing: "ease-in-out", fill: "both" as const };
      layer.animate(into, time);
      g.el.animate(out, time).onfinish = () => ghost.current === g && clearGhost();
    };
    if (settled) {
      start();
      return;
    }
    // Ainda a carregar: por baixo não se vê nada até a cor nova estar pronta.
    layer.animate([{ opacity: 0 }, { opacity: 0 }], { duration: SWAP_WAIT_MS });
    const timer = setTimeout(start, SWAP_WAIT_MS);
    return () => clearTimeout(timer);
  }, [index, settled, clearGhost]);
  useEffect(() => clearGhost, [clearGhost]);

  useEffect(() => {
    if (motion.current.spread < 1) glide();
  }, [glide]);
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

  const share = n > 1 ? SHARE : 1;
  const stage = size.w ? size : null;
  const placed = (x: VariantPhoto, shape: PhotoShape) => ({
    shape,
    ...fitted(shape, x.cutout, stage!, share),
  });
  // Referência: a fotografia principal. Assim, a primeira coisa que se vê nunca salta.
  const main = photos[0];
  const mainShape = main && shapeOf(main.src);
  const aligned = (x: VariantPhoto) => {
    const own = shapeOf(x.src);
    if (!stage || !own || !main || !mainShape || x === main) return undefined;
    const t = alignTo(placed(main, mainShape), placed(x, own));
    return t
      ? `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px) scale(${t.scale.toFixed(4)})`
      : undefined;
  };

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
      <div ref={live} className="absolute inset-0">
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
              className="pointer-events-none absolute inset-0"
              style={orbitStyle(i - first, opens ? 0 : 1)}
            >
              {!failed[x.src] && (
                <img
                  data-photo={i}
                  src={photoUrl(x.src, STAGE_WIDTH)}
                  alt={on ? label : ""}
                  draggable={false}
                  loading={eager || x.color ? "eager" : "lazy"}
                  fetchPriority={eager && on ? "high" : "auto"}
                  // O ref apanha o que carregou ou falhou antes de a página ficar ativa.
                  ref={(img) => {
                    if (!img?.complete || loaded[x.src] || failed[x.src]) return;
                    if (img.naturalWidth) ready(x.src);
                    else if (!showOriginal(img, x.src)) setFailed((s) => ({ ...s, [x.src]: true }));
                  }}
                  onLoad={() => ready(x.src)}
                  onError={(e) => {
                    if (!showOriginal(e.currentTarget, x.src))
                      setFailed((s) => ({ ...s, [x.src]: true }));
                  }}
                  // Com fundo próprio, fica mais pequena quando há outras à volta, para não se taparem.
                  className={cn(
                    "pointer-events-auto absolute inset-0 m-auto max-h-full max-w-full select-none",
                    x.cutout
                      ? // 580 px: maior do que isto, os recortes (cerca de 750 px) perdem nitidez.
                        "h-[min(86%,580px)] w-[min(86%,580px)] object-contain"
                      : cn("rounded-[2px] object-contain", n > 1 && "max-h-[74%] max-w-[74%]"),
                  )}
                  style={{
                    transform: aligned(x),
                    ...(x.cutout ? { filter: "drop-shadow(0 12px 12px rgb(0 0 0 / 0.12))" } : {}),
                    ...(on && zoom
                      ? { scale: "2.2", transformOrigin: "var(--zx, 50%) var(--zy, 50%)" }
                      : {}),
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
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

/** A primeira fotografia de cada cor, já pronta quando se escolhe a cor. */
function firstOfEachColor(photos: VariantPhoto[]) {
  const seen = new Set<string>();
  const out: number[] = [];
  photos.forEach((x, i) => {
    if (!x.color || seen.has(x.color) || out.length >= READY_COLORS) return;
    seen.add(x.color);
    out.push(i);
  });
  return out;
}

function around(index: number, n: number): ReadonlySet<number> {
  const out = new Set<number>();
  for (let i = Math.max(0, index - REACH); i <= Math.min(n - 1, index + REACH); i++) out.add(i);
  return out;
}
