import { useEffect, useRef, useState, type PointerEvent, type TouchEvent } from "react";
import { ArrowLeft, ArrowRight, ZoomIn, ZoomOut } from "lucide-react";
import type { VariantPhoto } from "@/lib/variants";
import { cn } from "@/lib/utils";
import { Thumb } from "./Thumb";

const two = (n: number) => String(n).padStart(2, "0");
const TRANSITION_MS = 380;

type Layer = { photo: VariantPhoto; id: number };

/**
 * Fotografia principal. A imagem nova só entra depois de carregada, por cima da anterior, que sai
 * com um ligeiro desfoque. Trocas rápidas: conta sempre o último pedido.
 */
function Stage({
  photo,
  alt,
  dir,
  zoom,
  eager,
}: {
  photo: VariantPhoto;
  alt: string;
  dir: 1 | -1;
  zoom: boolean;
  eager?: boolean | undefined;
}) {
  const [layers, setLayers] = useState<Layer[]>([{ photo, id: 0 }]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const current = layers[layers.length - 1];

  useEffect(() => {
    if (current?.photo.src === photo.src) {
      setLoading(false);
      return;
    }
    let live = true;
    const slow = setTimeout(() => live && setLoading(true), 150);
    const done = (fn: () => void) => () => {
      if (!live) return;
      clearTimeout(slow);
      setLoading(false);
      fn();
    };
    const img = new Image();
    img.onload = done(() => {
      setFailed(null);
      setLayers((l) => [...l.slice(-1), { photo, id: (l[l.length - 1]?.id ?? 0) + 1 }]);
    });
    // Nunca deixa ficar a fotografia de outra cor no lugar da que falhou.
    img.onerror = done(() => {
      setFailed(photo.src);
      setLayers([]);
    });
    img.src = photo.src;
    return () => {
      live = false;
      clearTimeout(slow);
    };
  }, [photo, current?.photo.src]);

  useEffect(() => {
    if (layers.length < 2) return;
    const t = setTimeout(() => setLayers((l) => l.slice(-1)), TRANSITION_MS + 60);
    return () => clearTimeout(t);
  }, [layers]);

  const drop = (src: string, id: number) => {
    setFailed(src);
    setLayers((l) => l.filter((y) => y.id !== id));
  };

  return (
    <div
      className="absolute inset-0"
      aria-busy={loading || undefined}
      style={{ "--stage-dir": dir } as React.CSSProperties}
    >
      {layers.map(({ photo: x, id }, i) => {
        const top = i === layers.length - 1;
        return (
          <div
            key={id}
            aria-hidden={top ? undefined : true}
            className={cn("absolute inset-0", !top ? "stage-out" : id > 0 && "stage-in")}
          >
            <img
              src={x.src}
              alt={top ? alt : ""}
              draggable={false}
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : "auto"}
              // O ref apanha a falha que aconteceu antes de a página ficar ativa, que o onError já não vê.
              ref={(img) => {
                if (img?.complete && !img.naturalWidth) drop(x.src, id);
              }}
              onError={() => drop(x.src, id)}
              className={cn("h-full w-full select-none object-contain", x.cutout && "p-[6%]")}
              style={{
                ...(x.cutout ? { filter: "drop-shadow(0 18px 18px rgb(0 0 0 / 0.14))" } : {}),
                ...(top && zoom
                  ? { scale: "2.2", transformOrigin: "var(--zx, 50%) var(--zy, 50%)" }
                  : {}),
              }}
            />
          </div>
        );
      })}
      {loading && (
        <span aria-hidden className="stage-loading absolute inset-x-[30%] bottom-3 h-px" />
      )}
      {failed === photo.src && (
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

/**
 * Galeria com setas, contador, miniaturas, teclado, deslizar com o dedo e ampliação.
 * globalKeys: as setas do teclado funcionam sem ser preciso focar a galeria (vista rápida).
 */
export function ProductGallery({
  photos,
  index,
  onIndex,
  alt,
  stageClassName,
  className,
  eager,
  globalKeys,
  note,
}: {
  photos: VariantPhoto[];
  index: number;
  onIndex: (index: number) => void;
  alt: string;
  stageClassName?: string;
  className?: string;
  eager?: boolean;
  globalKeys?: boolean;
  note?: string | undefined;
}) {
  // Sentido do movimento: o da seta usada ou, ao saltar, o da posição na galeria.
  const [seen, setSeen] = useState<{ index: number; dir: 1 | -1 }>({ index, dir: 1 });
  const arrowDir = useRef<1 | -1 | null>(null);
  const dir = seen.index === index ? seen.dir : (arrowDir.current ?? (index > seen.index ? 1 : -1));
  useEffect(() => {
    setSeen((x) => (x.index === index ? x : { index, dir }));
    arrowDir.current = null;
    setZoom(false);
  }, [index, dir]);
  const [zoom, setZoom] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLUListElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = photos.length;

  const step = (d: 1 | -1) => {
    if (n < 2) return;
    arrowDir.current = d;
    onIndex((index + d + n) % n);
  };
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });

  useEffect(() => {
    if (!globalKeys) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input,select,textarea")) return;
      // Outra janela por cima (guia de tamanhos): as setas são dela.
      if (t?.closest?.('[role="dialog"]') !== stage.current?.closest('[role="dialog"]')) return;
      if (e.key === "ArrowLeft") stepRef.current(-1);
      if (e.key === "ArrowRight") stepRef.current(1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [globalKeys]);

  // Prepara só as fotografias vizinhas.
  const next = photos[(index + 1) % Math.max(1, n)]?.src;
  const previous = photos[(index - 1 + n) % Math.max(1, n)]?.src;
  useEffect(() => {
    const t = setTimeout(() => {
      for (const src of new Set([next, previous])) if (src) new Image().src = src;
    }, 300);
    return () => clearTimeout(t);
  }, [next, previous]);

  // A miniatura ativa fica visível sem mexer no deslocamento da página.
  useEffect(() => {
    const list = thumbs.current;
    const el = list?.children[index] as HTMLElement | undefined;
    if (!list || !el) return;
    const left = el.offsetLeft - (list.clientWidth - el.clientWidth) / 2;
    list.scrollTo?.({ left, behavior: "smooth" });
  }, [index, n]);

  const aim = (e: PointerEvent<HTMLDivElement>) => {
    if (!zoom) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--zx", `${((e.clientX - r.left) / r.width) * 100}%`);
    e.currentTarget.style.setProperty("--zy", `${((e.clientY - r.top) / r.height) * 100}%`);
  };
  const onTouchEnd = (e: TouchEvent) => {
    const from = touch.current;
    touch.current = null;
    const to = e.changedTouches[0];
    if (!from || !to || zoom) return;
    const dx = to.clientX - from.x;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(to.clientY - from.y) * 1.3)
      step(dx < 0 ? 1 : -1);
  };

  const photo = photos[index];
  if (!photo)
    return (
      <div className={cn("flex min-w-0 flex-col", className)}>
        <div className={cn("plate relative grid place-items-center", stageClassName)}>
          <p className="num text-xs uppercase tracking-wide">Fotografia em breve</p>
        </div>
      </div>
    );

  const label = [alt, photo.color, n > 1 ? `fotografia ${index + 1} de ${n}` : ""]
    .filter(Boolean)
    .join(", ");
  const arrow =
    "grid size-11 place-items-center rounded-full border border-border transition-colors duration-200 hover:border-foreground hover:bg-foreground hover:text-background";

  return (
    <div
      role="group"
      aria-roledescription="galeria"
      aria-label={`Fotografias de ${alt}`}
      className={cn("flex min-w-0 flex-col", className)}
      onKeyDown={(e) => {
        if (globalKeys) return;
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
    >
      <div
        ref={stage}
        onPointerMove={aim}
        onPointerDown={aim}
        onPointerLeave={(e) => e.pointerType === "mouse" && setZoom(false)}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touch.current = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={onTouchEnd}
        className={cn(
          "relative overflow-hidden",
          zoom ? "touch-none" : "touch-pan-y",
          stageClassName,
        )}
      >
        <Stage photo={photo} alt={label} dir={dir} zoom={zoom} eager={eager} />
        <button
          type="button"
          aria-pressed={zoom}
          aria-label={zoom ? "Reduzir a fotografia" : "Ampliar a fotografia"}
          onClick={() => setZoom((z) => !z)}
          className="absolute bottom-3 right-3 grid size-11 place-items-center rounded-full bg-card/85 text-foreground transition-colors duration-200 hover:bg-foreground hover:text-background"
        >
          {zoom ? <ZoomOut className="size-4" /> : <ZoomIn className="size-4" />}
        </button>
      </div>

      <p aria-live="polite" className="min-h-5 px-4 pt-2 text-xs text-muted-foreground md:px-0">
        {note}
      </p>

      {n > 1 && (
        <div className="flex items-center justify-between gap-5 px-4 pt-2 md:px-0">
          <ul ref={thumbs} className="no-scrollbar relative flex min-w-0 gap-2 overflow-x-auto p-1">
            {photos.map((x, i) => (
              <li key={x.src} className="shrink-0">
                <button
                  type="button"
                  aria-label={`Ver fotografia ${i + 1} de ${n}${x.color ? `, ${x.color}` : ""}`}
                  aria-current={i === index}
                  onClick={() => onIndex(i)}
                  className={cn(
                    "group/thumb block size-14 overflow-hidden rounded-md border bg-card transition-colors duration-200 md:size-16",
                    i === index ? "border-foreground" : "border-border hover:border-foreground/50",
                  )}
                >
                  <Thumb
                    src={x.src}

                    loading="lazy"
                    className="h-full w-full object-contain p-1 transition-transform duration-200 group-hover/thumb:scale-105"
                  />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              aria-label="Fotografia anterior"
              onClick={() => step(-1)}
              className={arrow}
            >
              <ArrowLeft className="size-4" />
            </button>
            <span aria-hidden className="num w-14 text-center text-xs text-muted-foreground">
              {two(index + 1)} / {two(n)}
            </span>
            <button
              type="button"
              aria-label="Fotografia seguinte"
              onClick={() => step(1)}
              className={arrow}
            >
              <ArrowRight className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
