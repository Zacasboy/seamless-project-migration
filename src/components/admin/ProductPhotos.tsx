import { useQueryClient } from "@tanstack/react-query";
import { Check, Trash2, Undo2, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { processProductPhoto, setEntry, type Engine } from "@/lib/cutout-flow";
import { AI_ORIGIN, cutoutMap, productPhotos, type PhotoEntry } from "@/lib/photos";
import { cn } from "@/lib/utils";

type Row = Record<string, unknown>;
const msg = (e: unknown) => (e instanceof Error ? e.message : "Não foi possível tratar a fotografia.");

export const ENGINE_LABEL: Record<Engine, string> = {
  auto: "Tratar automaticamente (recorta, cria ou descarta)",
  "replicate-ia": "Criar imagem só da peça com IA (~0,06 €)",
  replicate: "Recortar com BiRefNet (Replicate)",
  navegador: "Recortar no navegador (grátis)",
  comfyui: "Recortar com ComfyUI",
  "comfyui-nova": "Imagem nova com ComfyUI",
};

const STATE_LABEL = (e: PhotoEntry | undefined) => {
  if (!e) return { text: "Por tratar", tone: "text-muted-foreground" };
  const what = e.origem === AI_ORIGIN ? "Criada com IA" : e.tipo === "recorte" ? "Recorte" : e.tipo === "foto" ? "Imagem nova" : "Original com fundo";
  if (e.estado === "aprovado") return { text: `${what} · aprovado`, tone: "text-[var(--success,#2f6b3a)]" };
  if (e.estado === "descartado") return { text: "Descartada · fora da loja", tone: "text-muted-foreground" };
  if (e.estado === "rejeitado") return { text: `${what} · rejeitado`, tone: "text-destructive" };
  return { text: `${what} · por verificar`, tone: "text-[var(--warning,#8a5a00)]" };
};

export const describe = (p: Row) =>
  [p["title"], p["garment_type"], (p["color_options"] as string[] | undefined)?.[0]].filter(Boolean).join(", ");

const colorCount = (p: Row) => (p["color_options"] as string[] | null)?.length ?? 0;

/** Sai da loja, mas guarda o resultado e a cor para poder ser recuperada. */
const discarded = (e: PhotoEntry | undefined): PhotoEntry => {
  const { nota: _, ...rest } = e ?? { tipo: "fundo" as const, origem: "original" };
  return { ...rest, estado: "descartado" };
};
/** Volta a «Por verificar»: com o recorte que tinha ou, sem ele, a original com fundo. */
const recovered = ({ nota: _, ...e }: PhotoEntry): PhotoEntry => ({ ...e, estado: "pendente" });

/**
 * Cartão de verificação de uma fotografia: original à esquerda, resultado à direita (sobre o fundo
 * da loja ou xadrez, para ver restos de fundo). Só o que for aprovado aparece na loja.
 */
export function PhotoReviewCard({
  product,
  photo,
  entry,
  onChange,
  selected,
  onSelect,
  showTitle,
}: {
  showTitle?: boolean | undefined;
  product: Row;
  photo: string;
  entry: PhotoEntry | undefined;
  onChange: (map: Record<string, unknown>) => void;
  selected?: boolean | undefined;
  onSelect?: ((v: boolean) => void) | undefined;
}) {
  const id = product["id"] as string;
  const [busy, setBusy] = useState<string | null>(null);
  const [checker, setChecker] = useState(false);
  const run = async (fn: () => Promise<{ photo_cutouts?: Record<string, unknown>; map?: Record<string, unknown> }>) => {
    setBusy("A tratar…");
    try {
      const r = await fn();
      onChange((r.map ?? r.photo_cutouts)!);
    } catch (e) {
      toast.error(msg(e));
    } finally {
      setBusy(null);
    }
  };
  const set = (v: PhotoEntry | null) => run(() => setEntry(id, photo, v));
  const redo = (engine: Engine) =>
    run(() =>
      processProductPhoto(id, photo, { engine, map: cutoutMap(product), oneColor: colorCount(product) <= 1, force: "recorte", description: describe(product), onStatus: setBusy }),
    );
  const st = STATE_LABEL(entry);
  const colors = (product["color_options"] as string[] | null) ?? [];
  const result = entry?.url;

  return (
    <li className={cn("border bg-card p-2 text-xs", selected && "outline outline-2 outline-foreground")}>
      {showTitle && (
        <a href={`/product/${String(product["slug"] ?? "")}`} target="_blank" rel="noopener" className="mb-1 block truncate text-sm hover:underline">
          {String(product["title"] ?? "")}
        </a>
      )}
      <div className="grid grid-cols-2 gap-1">
        <figure>
          <div className="plate aspect-[4/5] overflow-hidden">
            <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" />
          </div>
          <figcaption className="mt-0.5 text-muted-foreground">Original</figcaption>
        </figure>
        <figure>
          <button
            type="button"
            onClick={() => setChecker((v) => !v)}
            title="Alternar fundo da loja / xadrez para ver restos de fundo"
            className={cn("relative block aspect-[4/5] w-full overflow-hidden", checker ? "checker" : "plate")}
          >
            {result ? (
              <img src={result} alt="" loading="lazy" className={cn("h-full w-full", entry?.tipo === "recorte" ? "object-contain p-2" : "object-cover")} />
            ) : (
              <span className="grid h-full place-items-center p-2 text-center text-muted-foreground">
                {entry?.estado === "descartado" ? "Descartada" : entry?.tipo === "fundo" ? "Fica a original" : "Sem resultado"}
              </span>
            )}
            {busy && <span className="absolute inset-0 grid place-items-center bg-card/80 p-2 text-center">{busy}</span>}
          </button>
          <figcaption className="mt-0.5 text-muted-foreground">{entry?.estado === "descartado" ? "Resultado" : "Na loja"} {result ? "(toque: xadrez)" : ""}</figcaption>
        </figure>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className={st.tone}>{st.text}</p>
        {onSelect && entry?.estado === "pendente" && (
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={!!selected} onChange={(e) => onSelect(e.target.checked)} />
            Selecionar
          </label>
        )}
      </div>
      {entry?.nota && entry.estado !== "aprovado" && <p className="mt-1 text-muted-foreground">{entry.nota}</p>}
      <div className="mt-2 flex flex-wrap gap-1">
        {entry?.estado === "descartado" && (
          <Button size="sm" type="button" disabled={!!busy} onClick={() => set(recovered(entry))}>
            <Undo2 className="mr-1 h-3.5 w-3.5" /> Recuperar
          </Button>
        )}
        {entry && entry.estado !== "aprovado" && entry.estado !== "descartado" && (
          <Button size="sm" type="button" disabled={!!busy} onClick={() => set({ ...entry, estado: "aprovado" })}>
            <Check className="mr-1 h-3.5 w-3.5" /> Aprovar
          </Button>
        )}
        {entry && entry.estado !== "rejeitado" && entry.estado !== "descartado" && entry.tipo !== "fundo" && (
          <Button size="sm" variant="outline" type="button" disabled={!!busy} onClick={() => set({ ...entry, estado: "rejeitado" })}>
            <X className="mr-1 h-3.5 w-3.5" /> Rejeitar
          </Button>
        )}
        {!(entry?.tipo === "fundo" && entry.estado === "aprovado") && (
          <Button size="sm" variant="ghost" type="button" disabled={!!busy} onClick={() => set({ tipo: "fundo", estado: "aprovado", origem: "original" })}>
            Usar original com fundo
          </Button>
        )}
        {entry?.estado !== "descartado" && (
          <Button size="sm" variant="ghost" type="button" disabled={!!busy} onClick={() => set(discarded(entry))}>
            <Trash2 className="mr-1 h-3.5 w-3.5" /> Descartar
          </Button>
        )}
      </div>
      {entry && colors.length > 1 && (
        <label className="mt-2 flex items-center gap-2">
          <span className="shrink-0 text-muted-foreground">Cor na fotografia</span>
          <select
            value={colors.includes(entry.cor ?? "") ? entry.cor : ""}
            disabled={!!busy}
            onChange={(e) => set({ ...entry, cor: e.target.value })}
            className="h-8 min-w-0 flex-1 rounded border bg-card px-1"
          >
            <option value="">Não indicada</option>
            {colors.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
      <details className="mt-1">
        <summary className="cursor-pointer select-none py-1 underline">Refazer ou criar imagem nova</summary>
        <div className="flex flex-col items-start gap-1 pt-1">
          {(Object.keys(ENGINE_LABEL) as Engine[]).map((k) => (
            <button key={k} type="button" className="underline" disabled={!!busy} onClick={() => redo(k)}>
              {ENGINE_LABEL[k]}
            </button>
          ))}
          {entry && (
            <button type="button" className="text-muted-foreground underline" disabled={!!busy} onClick={() => set(null)}>
              Repor (por tratar)
            </button>
          )}
        </div>
      </details>
    </li>
  );
}

/** No editor do produto: verificação das fotografias deste produto. */
export function ProductPhotoPanel({ row, setRow }: { row: Row; setRow: (r: Row) => void }) {
  const qc = useQueryClient();
  if (!row["id"]) return null;
  const photos = productPhotos(row as never);
  if (!photos.length) return null;
  const map = cutoutMap(row as never);
  const pending = photos.filter((u) => map[u]?.estado === "pendente").length;
  return (
    <section className="space-y-3 border p-3" aria-labelledby="pp-title">
      <div>
        <h3 id="pp-title" className="font-medium">
          Fotografias na loja {pending > 0 && <span className="text-[var(--warning,#8a5a00)]">· {pending} por verificar</span>}
        </h3>
        <p className="text-xs text-muted-foreground">
          Só aparecem na loja os recortes e imagens novas aprovados. Fotografias com pessoa ficam com fundo; na loja mostra-se só uma.
        </p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {photos.map((u) => (
          <PhotoReviewCard
            key={u}
            product={row}
            photo={u}
            entry={map[u]}
            onChange={(m) => {
              setRow({ ...row, photo_cutouts: m });
              void qc.invalidateQueries({ queryKey: ["admin", "photo-review"] });
            }}
          />
        ))}
      </ul>
    </section>
  );
}

type Lite = { id: string; title: string; gallery: string[] | null; image_url: string | null; photo_cutouts?: unknown };

/**
 * O que falta tratar, ou tudo o que ainda não tem imagem limpa: sem tratamento, com fundo, recorte
 * rejeitado ou recorte por verificar. O que já foi aprovado sem fundo, criado com IA ou descartado não se refaz.
 */
export type BatchScope = "por-tratar" | "todas";
export function inScope(e: PhotoEntry | undefined, scope: BatchScope) {
  if (!e) return true;
  if (scope === "por-tratar" || e.estado === "descartado") return false;
  if (e.estado === "rejeitado" || e.tipo === "fundo") return true;
  return e.estado === "pendente" && e.origem === "replicate";
}
/** Custo máximo por fotografia, em euros (recorte, verificação e, se for preciso, imagem nova). */
const MAX_COST: Partial<Record<Engine, number>> = { auto: 0.07, "replicate-ia": 0.07, replicate: 0.0015 };
// Produtos tratados ao mesmo tempo; dentro de cada um as fotografias vão uma a uma, para não se sobreporem.
const PARALLEL = 3;

type Job = { p: Lite & Row; photos: string[] };

/** Trata as fotografias por tratar, ou refaz as que ficaram com fundo; o resultado fica por verificar. */
export function BatchPhotoButton({
  engine = "auto",
  scope = "por-tratar",
  onDone,
}: {
  engine?: Engine;
  scope?: BatchScope;
  onDone?: () => void;
}) {
  const qc = useQueryClient();
  const [plan, setPlan] = useState<Job[] | null>(null);
  const [state, setState] = useState<{ done: number; total: number; current: string } | null>(null);
  const stop = useRef(false);

  const prepare = async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- coluna nova fora dos tipos gerados
    const { data, error } = (await (supabase.from("products") as any)
      .select("id,title,garment_type,color_options,gallery,image_url,photo_cutouts,published")
      .order("created_at")) as { data: (Lite & Row)[] | null; error: { message: string } | null };
    if (error) {
      toast.error(
        /photo_cutouts/.test(error.message)
          ? "Falta aplicar a atualização da base de dados das fotografias (migration product_cutouts)."
          : "Não foi possível ler os produtos.",
      );
      return;
    }
    const jobs = (data ?? [])
      // Primeiro os artigos à venda: se o crédito acabar, ficam para o fim os rascunhos.
      .sort((a, b) => Number(!!b["published"]) - Number(!!a["published"]))
      .map((p) => ({ p, photos: productPhotos(p).filter((u) => inScope(cutoutMap(p)[u], scope)) }))
      .filter((j) => j.photos.length);
    if (jobs.length) setPlan(jobs);
    else toast.success(scope === "por-tratar" ? "Não há fotografias por tratar." : "Todas as fotografias já estão tratadas.");
  };

  const start = async (jobs: Job[]) => {
    setPlan(null);
    stop.current = false;
    const total = jobs.reduce((n, j) => n + j.photos.length, 0);
    let ok = 0, failed = 0, dropped = 0;
    const queue = [...jobs];
    const treat = async ({ p, photos }: Job) => {
      let map = cutoutMap(p);
      for (const u of photos) {
        if (stop.current) return;
        setState({ done: ok + failed, total, current: p.title });
        try {
          const r = await processProductPhoto(p.id, u, { engine, map, oneColor: colorCount(p) <= 1, description: describe(p) });
          map = cutoutMap({ photo_cutouts: r.map });
          ok++;
          if (r.entry.estado === "descartado") dropped++;
        } catch (e) {
          failed++;
          if (failed === 1) toast.error(msg(e));
          // Sem chave ou sem saldo, as seguintes falham todas da mesma maneira.
          if (/saldo|REPLICATE_API_TOKEN/.test(msg(e))) stop.current = true;
        }
      }
    };
    const worker = async () => {
      for (let j = queue.shift(); j && !stop.current; j = queue.shift()) await treat(j);
    };
    await Promise.all(Array.from({ length: engine.startsWith("comfyui") || engine === "navegador" ? 1 : PARALLEL }, worker));
    setState(null);
    void qc.invalidateQueries({ queryKey: ["admin"] });
    onDone?.();
    toast.success(
      `${ok} fotografias tratadas${dropped ? `, ${dropped} descartadas` : ""}${failed ? `, ${failed} com erro` : ""}.`,
    );
  };

  if (state)
    return (
      <div className="flex items-center gap-3 text-sm" role="status" aria-live="polite">
        <span className="num">
          {state.done}/{state.total}
        </span>
        <span className="max-w-[16rem] truncate text-muted-foreground">{state.current}</span>
        <Button size="sm" variant="outline" type="button" onClick={() => (stop.current = true)}>
          Parar
        </Button>
      </div>
    );
  if (plan) {
    const total = plan.reduce((n, j) => n + j.photos.length, 0);
    const cost = MAX_COST[engine];
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
        <span>
          {total} {total === 1 ? "fotografia" : "fotografias"}
          {cost ? `, no máximo ${(total * cost).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : ", grátis"}. Deixe
          a página aberta.
        </span>
        <Button size="sm" type="button" onClick={() => void start(plan)}>
          Começar
        </Button>
        <Button size="sm" variant="outline" type="button" onClick={() => setPlan(null)}>
          Cancelar
        </Button>
      </div>
    );
  }
  return (
    <Button variant="outline" type="button" onClick={prepare}>
      {scope === "por-tratar" ? "Tratar fotografias por tratar" : "Tratar todos os produtos"}
    </Button>
  );
}
