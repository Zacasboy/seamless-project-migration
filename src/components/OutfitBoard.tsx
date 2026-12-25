import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { euro } from "@/lib/cart";
import { BACKGROUNDS, type BackgroundKey, type Layout } from "@/lib/outfits";
import { zoneOf, type Zone } from "@/lib/outfit-zones";
import { Photo } from "@/components/Photo";
import { isPlainClick } from "@/components/product/ProductLink";
import { useQuickView } from "@/components/product/quick-view-state";
import { cn } from "@/lib/utils";

/** Largura do quadro: metade do ecrã no máximo, e o ecrã todo no telemóvel. */
const BOARD_SIZES = "(min-width: 768px) 50vw, 100vw";

export type BoardPiece = {
  key: string;
  productId: string;
  slug: string;
  title: string;
  price: number;
  image: string;
  color?: string | null;
  layout: Layout;
};

/**
 * Quadro de um conjunto em "flat-lay". Na loja: passar o rato (ou focar) destaca uma peça e esbate
 * as outras; clicar abre o artigo na vista rápida. Em ecrã tátil, o 1.º toque destaca e o 2.º abre.
 * No painel (editable), as peças arrastam-se e devolvem a nova posição.
 */
export function OutfitBoard({
  title,
  background = "cinza",
  pieces,
  editable,
  onMove,
  selected,
  onSelect,
  className,
  eager,
  hotspots,
  currentProductId,
  photo,
  showRegions,
}: {
  title: string;
  background?: string | null | undefined;
  pieces: BoardPiece[];
  editable?: boolean | undefined;
  onMove?: ((key: string, layout: Layout) => void) | undefined;
  selected?: string | null | undefined;
  onSelect?: ((key: string) => void) | undefined;
  className?: string | undefined;
  eager?: boolean | undefined;
  /** Pontos sobre cada peça ("shop the look"), para mostrar que se pode tocar. */
  hotspots?: boolean | undefined;
  /** Produto da página atual: a etiqueta diz «Está a ver». */
  currentProductId?: string | undefined;
  /**
   * Fotografia do conjunto (por IA, aprovada). Cada peça fica clicável na sua zona (layout.zone),
   * detetada na fotografia ou posta à mão; peças sem zona não ficam clicáveis sobre a fotografia.
   */
  photo?: string | null | undefined;
  /** No painel: mostra o contorno de cada peça sobre a fotografia, para confirmar que coincidem. */
  showRegions?: boolean | undefined;
}) {
  const bg = BACKGROUNDS[(background ?? "cinza") as BackgroundKey] ?? BACKGROUNDS.cinza;
  const [active, setActive] = useState<string | null>(null);
  const quickView = useQuickView();
  const pointer = useRef<string>("mouse");
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ key: string; dx: number; dy: number } | null>(null);
  const resize = useRef<{ key: string; x0: number; y0: number; w0: number; h0: number } | null>(null);
  const focus = editable ? selected : active;

  const startDrag = (e: ReactPointerEvent, p: BoardPiece) => {
    if (!editable || !board.current) return;
    e.preventDefault();
    onSelect?.(p.key);
    const r = board.current.getBoundingClientRect();
    const at = photo ? zoneOf(p.layout) ?? p.layout : p.layout;
    drag.current = {
      key: p.key,
      dx: ((e.clientX - r.left) / r.width) * 100 - at.x,
      dy: ((e.clientY - r.top) / r.height) * 100 - at.y,
    };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const moveDrag = (e: ReactPointerEvent, p: BoardPiece) => {
    if (!drag.current || drag.current.key !== p.key || !board.current) return;
    const r = board.current.getBoundingClientRect();
    const x = Math.max(-10, Math.min(95, ((e.clientX - r.left) / r.width) * 100 - drag.current.dx));
    const y = Math.max(-10, Math.min(95, ((e.clientY - r.top) / r.height) * 100 - drag.current.dy));
    const pos = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    // Sobre a fotografia mexe-se só a zona clicável; a posição na composição fica igual.
    const z = photo ? zoneOf(p.layout) : null;
    onMove?.(p.key, z ? { ...p.layout, zone: { ...z, ...pos, origem: "mao" } } : { ...p.layout, ...pos });
  };
  // Sobre a fotografia por IA: a pega no canto redimensiona a zona clicável (largura e altura livres).
  const startResize = (e: ReactPointerEvent, p: BoardPiece, el: HTMLElement | null) => {
    if (!board.current || !el) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect?.(p.key);
    const r = board.current.getBoundingClientRect();
    const z = zoneOf(p.layout);
    resize.current = { key: p.key, x0: e.clientX, y0: e.clientY, w0: z?.w ?? p.layout.w, h0: z?.h ?? (el.offsetHeight / r.height) * 100 };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const moveResize = (e: ReactPointerEvent, p: BoardPiece) => {
    const s = resize.current;
    if (!s || s.key !== p.key || !board.current) return;
    e.stopPropagation();
    const r = board.current.getBoundingClientRect();
    const w = Math.max(4, Math.min(100, s.w0 + ((e.clientX - s.x0) / r.width) * 100));
    const h = Math.max(4, Math.min(100, s.h0 + ((e.clientY - s.y0) / r.height) * 100));
    const z = zoneOf(p.layout);
    if (!z) return;
    onMove?.(p.key, { ...p.layout, zone: { ...z, w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10, origem: "mao" } });
  };

  return (
    <div
      ref={board}
      role="group"
      aria-label={`Conjunto: ${title}`}
      onMouseLeave={() => !editable && setActive(null)}
      className={cn("relative isolate aspect-[4/5] w-full touch-pan-y select-none overflow-hidden", className)}
      style={{ background: bg.css }}
    >
      {photo && (
        <Photo
          src={photo}
          sizes={BOARD_SIZES}
          alt=""
          aria-hidden
          loading={eager ? "eager" : "lazy"}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      )}
      {pieces.map((p) => {
        // Sobre a fotografia só há zona clicável onde a peça foi encontrada (ou posta à mão):
        // uma peça sem zona não ganha um contorno solto num sítio qualquer.
        const zone: Zone | null = photo ? zoneOf(p.layout) : null;
        if (photo && !zone) return null;
        const isOn = focus === p.key;
        const dim = !!focus && !isOn && !photo;
        const rot = zone ? 0 : p.layout.r;
        const style = {
          left: `${zone ? zone.x : p.layout.x}%`,
          top: `${zone ? zone.y : p.layout.y}%`,
          width: `${zone ? zone.w : p.layout.w}%`,
          ...(zone ? { height: `${zone.h}%` } : {}),
          // Zonas mais pequenas por cima das maiores (o cinto por cima das calças).
          zIndex: isOn ? 50 : zone ? 40 - Math.min(39, Math.round((zone.w * zone.h) / 260)) : p.layout.z,
          transform: `rotate(${rot}deg) ${isOn && !editable && !photo ? "translateY(-1.5%) scale(1.04)" : ""}`,
          // Sobre a fotografia: a peça em foco fica iluminada e o resto escurece ligeiramente.
          ...(photo && isOn && !editable ? { boxShadow: "0 0 0 9999px rgba(0,0,0,.28)", borderRadius: "6px" } : {}),
          ...(photo && showRegions ? { outline: "2px dashed rgba(255,255,255,.9)", outlineOffset: "-2px" } : {}),
        };
        const img = zone ? (
          showRegions ? (
            <span className="pointer-events-none absolute left-1 top-1 max-w-[95%] truncate bg-black/60 px-1 text-[10px] leading-4 text-white">{p.title}</span>
          ) : null
        ) : (
          <Photo
            src={p.image}
            sizes="(min-width: 768px) 25vw, 50vw"
            alt=""
            draggable={false}
            loading={eager ? "eager" : "lazy"}
              className="block h-auto w-full"
            style={{
              // Fotografias com fundo claro "fundem-se" no quadro; recortes ganham sombra natural.
              mixBlendMode: !p.layout.cutout && bg.light ? "multiply" : undefined,
              filter: p.layout.cutout ? "drop-shadow(0 10px 14px rgba(0,0,0,.22))" : undefined,
            }}
          />
        );
        const cls = cn(
          "absolute block outline-none transition-[transform,opacity,filter,box-shadow] duration-300 ease-out motion-reduce:transition-none",
          dim && "opacity-35 saturate-50",
          editable && "cursor-move",
          editable && isOn && "outline outline-2 outline-offset-2 outline-[var(--brand-accent)]",
        );
        if (editable)
          return (
            <div
              key={p.key}
              className={cls}
              style={style}
              onPointerDown={(e) => startDrag(e, p)}
              onPointerMove={(e) => moveDrag(e, p)}
              onPointerUp={() => (drag.current = null)}
            >
              {img}
              {photo && isOn && (
                <span
                  role="presentation"
                  title="Arraste para redimensionar a zona"
                  className="absolute -bottom-2 -right-2 z-10 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-white bg-[var(--brand-accent)] shadow"
                  onPointerDown={(e) => startResize(e, p, e.currentTarget.parentElement)}
                  onPointerMove={(e) => moveResize(e, p)}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    resize.current = null;
                  }}
                />
              )}
            </div>
          );
        return (
          <a
            key={p.key}
            href={`/product/${p.slug}`}
            aria-label={`${p.title}${p.color ? `, ${p.color}` : ""}, ${euro(p.price)}`}
            className={cn(cls, "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground")}
            style={style}
            onPointerDown={(e) => (pointer.current = e.pointerType)}
            onMouseEnter={() => {
              setActive(p.key);
              quickView.prepare(p.slug);
            }}
            onFocus={() => setActive(p.key)}
            onClick={(e) => {
              // Toque: o primeiro destaca, o segundo abre.
              if (pointer.current !== "mouse" && active !== p.key) {
                e.preventDefault();
                setActive(p.key);
                return;
              }
              if (!isPlainClick(e)) return;
              e.preventDefault();
              quickView.open({ slug: p.slug, ...(p.color ? { color: p.color, suggested: true } : {}) });
            }}
          >
            {img}
            {hotspots && (
              <span
                aria-hidden
                className={cn(
                  "pointer-events-none absolute left-1/2 top-1/2 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow-md ring-1 ring-black/10 transition-opacity duration-300",
                  isOn ? "opacity-0" : "opacity-100",
                )}
                style={{ transform: `translate(-50%,-50%) rotate(${-rot}deg)` }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-neutral-900" />
              </span>
            )}
          </a>
        );
      })}
      {/* Etiqueta da peça destacada */}
      {!editable &&
        pieces
          .filter((p) => p.key === active)
          .map((p) => (
            <div
              key={p.key}
              aria-hidden
              className="pointer-events-none absolute inset-x-3 bottom-3 z-[60] flex items-center justify-between gap-3 bg-card/95 px-3 py-2 text-sm shadow-sm motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1"
            >
              <span className="min-w-0 truncate">
                {p.title}
                {p.color ? <span className="text-muted-foreground"> · {p.color}</span> : null}
              </span>
              <span className="num shrink-0">
                {currentProductId === p.productId ? <span className="mr-2 text-xs text-muted-foreground">Está a ver</span> : null}
                {euro(p.price)}
              </span>
            </div>
          ))}
    </div>
  );
}
