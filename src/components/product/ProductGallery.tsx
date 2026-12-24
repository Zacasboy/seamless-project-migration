import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight, ZoomIn, ZoomOut } from "lucide-react";
import type { VariantPhoto } from "@/lib/variants";
import { cn } from "@/lib/utils";
import { OrbitStage } from "./OrbitStage";
import { SwapText } from "./SwapText";
import { Thumb } from "./Thumb";

const two = (n: number) => String(n).padStart(2, "0");
/**
 * Galeria em arco, com setas, contador, miniaturas, teclado, deslizar com o dedo e ampliação.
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
  opens,
  swap,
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
  /** Vista rápida: a fotografia abre a partir do cartão. */
  opens?: boolean;
  /** A última mudança foi de cor. */
  swap?: boolean;
  note?: string | undefined;
}) {
  const [zoom, setZoom] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLUListElement>(null);
  const n = photos.length;

  const step = (d: 1 | -1) => {
    if (n < 2) return;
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

  useEffect(() => setZoom(false), [index]);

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
        className={cn(
          "relative",
          // Na vista rápida o arco pode passar das margens do palco; ampliada, a fotografia não.
          zoom || !opens ? "overflow-hidden" : "",
          zoom ? "touch-none" : "touch-pan-y",
          stageClassName,
        )}
      >
        <OrbitStage
          photos={photos}
          index={index}
          onIndex={onIndex}
          label={label}
          zoom={zoom}
          eager={eager}
          opens={opens}
          swap={swap}
        />
        {photo.color && !zoom && (
          <p
            className={cn(
              "pointer-events-none absolute left-4 top-4 z-30 max-w-[34%] text-[clamp(1.375rem,3vw,2.75rem)] font-semibold leading-[0.95] tracking-[-0.03em]",
              opens ? "md:left-0 md:top-10" : "md:left-6 md:top-6",
            )}
          >
            <SwapText text={photo.color} />
          </p>
        )}
        <button
          type="button"
          aria-pressed={zoom}
          aria-label={zoom ? "Reduzir a fotografia" : "Ampliar a fotografia"}
          onClick={() => setZoom((z) => !z)}
          className="absolute bottom-3 right-3 z-30 grid size-11 place-items-center rounded-full bg-card/85 text-foreground transition-colors duration-200 hover:bg-foreground hover:text-background"
        >
          {zoom ? <ZoomOut className="size-4" /> : <ZoomIn className="size-4" />}
        </button>
      </div>

      <p aria-live="polite" className="min-h-5 px-4 pt-2 text-xs text-muted-foreground md:px-0">
        {[note, photo.ai && "Imagem criada com IA a partir das fotografias do artigo."].filter(Boolean).join(" ")}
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
