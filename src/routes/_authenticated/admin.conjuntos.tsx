/* eslint-disable @typescript-eslint/no-explicit-any -- tabelas editoriais com colunas opcionais (galeria/posição) */
import { createFileRoute } from "@tanstack/react-router";
import { safeHref } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AdminHeader, Panel } from "@/components/admin/AdminHeader";
import { approvedOutfitPhoto } from "@/lib/outfits.functions";
import { OutfitBoard, type BoardPiece } from "@/components/OutfitBoard";
import { StatusPill } from "@/components/StatusPill";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { euro } from "@/lib/cart";
import {
  BACKGROUNDS,
  autoLayout,
  fitLayout,
  boardPieces,
  roleOf,
  slugifyOutfit,
  sortByRole,
  suggestOutfits,
  type BackgroundKey,
  type Layout,
  type Role,
  publishError,
  GAP_LABEL,
  gapCandidates,
  lookGaps,
} from "@/lib/outfits";
import { imageToBoard, parseDetection, zoneOf, type Detection } from "@/lib/outfit-zones";
import { cutoutFor, cutoutMap, draftCutoutFor, isStoredCutout, productOnlyPhotos, productPhotos } from "@/lib/photos";
import { locateOutfitPieces, reshootOutfit, saveCutout } from "@/lib/cutouts.functions";
import { processProductPhoto } from "@/lib/cutout-flow";
import { ALL_PALETTES, colorInPalette, paletteByName } from "@/lib/color-palettes";
import { ColorDot, PaletteField, Swatches } from "@/components/admin/PalettePicker";
import { Mannequin3DPreview } from "@/components/outfit/Mannequin3DPreview";
import { ROLE_PART, dressMannequin, SLOT_ORDER } from "@/lib/mannequin-outfit";
import { GarmentComparison, StatusBadge, type ComparablePiece } from "@/components/outfit/GarmentComparison";
import { finalStatus, useGarmentReviews } from "@/lib/garment/reviews";
import { FIT_LABEL, KIND_LABEL, MATERIAL_LABEL } from "@/lib/garment/classify";

export const Route = createFileRoute("/_authenticated/admin/conjuntos")({ component: Page });

type Product = {
  id: string;
  slug: string;
  title: string;
  price: number | string;
  category: string | null;
  garment_type: string | null;
  description?: string | null;
  gender: string | null;
  color_options: string[] | null;
  image_url: string | null;
  gallery?: string[] | null;
  photo_cutouts?: unknown;
  published: boolean;
  is_demo: boolean;
};
type Piece = { key: string; productId: string; color: string; size: string; image: string; layout: Layout };
type Draft = {
  id?: string;
  title: string;
  description: string;
  status: "draft" | "published";
  background: BackgroundKey;
  gender: string;
  palette: string;
  cover: string;
  aiImage: string;
  aiStatus: "" | "pendente" | "aprovado" | "rejeitado";
  pieces: Piece[];
};

const ROLE_LABEL: Record<Role, string> = {
  cima: "Parte de cima",
  camada: "Casaco",
  calcas: "Calças",
  calcado: "Calçado",
  acessorio: "Acessório",
  mala: "Mala",
};
const emptyDraft = (): Draft => ({
  title: "",
  description: "",
  status: "draft",
  background: "loja",
  gender: "homem",
  palette: "",
  cover: "",
  aiImage: "",
  aiStatus: "",
  pieces: [],
});
const newKey = () => Math.random().toString(36).slice(2, 10);

function useData() {
  const products = useQuery({
    queryKey: ["admin", "outfit-products"],
    queryFn: async () => {
      const { data, error } = await (supabase.from("products") as any)
        .select("*")
        .eq("is_demo", false)
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data as Product[];
    },
  });
  const outfits = useQuery({
    queryKey: ["admin", "outfits"],
    queryFn: async () => {
      const { data: o, error } = await (supabase.from("editorial_outfits" as any) as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      const ids = (o ?? []).map((x: any) => x.id);
      const { data: items } = ids.length
        ? await (supabase.from("editorial_outfit_items" as any) as any).select("*").in("outfit_id", ids).order("position")
        : { data: [] };
      return (o ?? []).map((x: any) => ({ ...x, items: (items ?? []).filter((i: any) => i.outfit_id === x.id) }));
    },
  });
  return { products, outfits };
}

function Page() {
  const qc = useQueryClient();
  const { products, outfits } = useData();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const catalog = products.data ?? [];
  const live = catalog.filter((p) => p.published);

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "draft" | "published" }) => {
      const { error } = await (supabase.from("editorial_outfits" as any) as any).update({ status }).eq("id", id);
      if (error) throw new Error(status === "published" ? `Não foi possível publicar: ${publishError(error.message)}` : error.message);
      return status;
    },
    onSuccess: (status) => {
      toast.success(status === "published" ? "Conjunto publicado na loja." : "Conjunto retirado da loja (fica como rascunho).");
      void qc.invalidateQueries({ queryKey: ["admin", "outfits"] });
      void qc.invalidateQueries({ queryKey: ["outfits"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from("editorial_outfits" as any) as any).delete().eq("id", id);
      if (error)
        throw new Error(
          /only in draft/i.test(error.message)
            ? "Não foi possível apagar: falta a atualização da base de dados (migration editorial_item_guard_cascade)."
            : /foreign key|collection_items/i.test(error.message)
              ? "Este conjunto está numa coleção. Retire-o da coleção primeiro."
              : error.message,
        );
    },
    onSuccess: () => {
      toast.success("Conjunto apagado.");
      void qc.invalidateQueries({ queryKey: ["admin", "outfits"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const fromSuggestion = (s: ReturnType<typeof suggestOutfits>[number]): Draft => {
    const ordered = sortByRole(s.items);
    const layouts = autoLayout(ordered);
    return {
      ...emptyDraft(),
      title: s.title,
      gender: s.gender,
      palette: s.palette,
      background: "loja",
      pieces: ordered.map((it, i) => {
        const p = catalog.find((x) => x.id === it.productId)!;
        const cut = cutoutFor(p);
        return { key: newKey(), productId: p.id, color: it.color, size: "", image: cut ?? productPhotos(p)[0] ?? "", layout: { ...layouts[i]!, cutout: !!cut } };
      }),
    };
  };

  const edit = (o: any) => {
    const auto = boardPieces(o.items, catalog);
    setDraft({
      id: o.id,
      title: o.title,
      description: o.description ?? "",
      status: o.status === "published" ? "published" : "draft",
      background: (o.background ?? "cinza") as BackgroundKey,
      gender: o.gender ?? "homem",
      palette: o.palette ?? "",
      cover: o.cover_url ?? "",
      aiImage: o.ai_image_url ?? "",
      aiStatus: o.ai_status ?? "",
      pieces: o.items
        .filter((i: any) => catalog.some((p) => p.id === i.product_id))
        .map((i: any) => ({
          key: i.id,
          productId: i.product_id,
          color: i.color ?? "",
          size: i.size ?? "",
          image: i.image_url ?? auto.find((a) => a.key === i.id)?.image ?? "",
          layout: auto.find((a) => a.key === i.id)?.layout ?? { x: 10, y: 10, w: 40, r: 0, z: 1 },
        })),
    });
  };

  return (
    <>
      <AdminHeader
        title="Conjuntos"
        intro="Junte 2 ou mais produtos do catálogo numa composição pronta a vestir. Na loja, cada peça destaca-se ao passar o rato e abre o artigo."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowSuggestions((v) => !v)} disabled={!live.length}>
              {showSuggestions ? "Esconder sugestões" : "Sugerir conjuntos"}
            </Button>
            <Button onClick={() => setDraft(emptyDraft())}>Novo conjunto</Button>
          </div>
        }
      />
      {draft && (
        <Editor
          draft={draft}
          setDraft={setDraft}
          catalog={catalog}
          onDone={() => {
            setDraft(null);
            void qc.invalidateQueries({ queryKey: ["admin", "outfits"] });
            void qc.invalidateQueries({ queryKey: ["outfits"] });
          }}
        />
      )}
      {showSuggestions && !draft && <Suggestions catalog={catalog} onUse={(s) => setDraft(fromSuggestion(s))} />}
      <Panel>
        <h2 className="text-xl">Conjuntos guardados</h2>
        {outfits.isError && <p role="alert" className="mt-2 text-sm text-destructive">{(outfits.error as Error).message}</p>}
        {!outfits.isLoading && !(outfits.data ?? []).length && (
          <p className="mt-2 text-sm text-muted-foreground">
            Ainda não há conjuntos. Use «Sugerir conjuntos» para começar a partir das combinações de cores da marca.
          </p>
        )}
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {(outfits.data ?? []).map((o: any) => {
            const pieces = boardPieces(o.items, catalog);
            return (
              <div key={o.id}>
                <OutfitBoard title={o.title} background={o.background} pieces={pieces} photo={approvedOutfitPhoto(o)} />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate font-medium">{o.title}</p>
                  <StatusPill tone={o.status === "published" ? "pass" : "warn"}>
                    {o.status === "published" ? "Publicado" : "Rascunho"}
                  </StatusPill>
                </div>
                <p className="text-xs text-muted-foreground">{pieces.length} peças</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => edit(o)}>
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant={o.status === "published" ? "outline" : "default"}
                    disabled={setStatus.isPending}
                    onClick={() => setStatus.mutate({ id: o.id, status: o.status === "published" ? "draft" : "published" })}
                  >
                    {o.status === "published" ? "Retirar da loja" : "Publicar na loja"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => confirm("Apagar este conjunto? Os produtos ficam.") && remove.mutate(o.id)}
                  >
                    Apagar
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
    </>
  );
}

function Suggestions({ catalog, onUse }: { catalog: Product[]; onUse: (s: ReturnType<typeof suggestOutfits>[number]) => void }) {
  const [only, setOnly] = useState("");
  const list = useMemo(() => {
    const pal = paletteByName(only);
    return suggestOutfits(catalog, 8, pal ? [pal] : ALL_PALETTES);
  }, [catalog, only]);
  return (
    <Panel>
      <h2 className="text-xl">Sugestões pelas combinações de cores</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Junta parte de cima, calças e calçado do mesmo público com cores que combinam (Chocolate e creme, Azul-marinho e camel…).
        Escolha uma para editar e guardar.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="s-p">Paleta</label>
        <select id="s-p" value={only} onChange={(e) => setOnly(e.target.value)} className="h-9 border bg-card px-2">
          <option value="">Todas as paletas</option>
          {ALL_PALETTES.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name} · {p.mood}
            </option>
          ))}
        </select>
        {paletteByName(only) && <Swatches palette={paletteByName(only)!} size={16} />}
      </div>
      {list.length === 0 ? (
        <p className="mt-4 text-sm">
          {only
            ? `Não há peças com as cores de «${only}» em parte de cima, calças e calçado. Experimente outra paleta.`
            : "Ainda não há peças suficientes: são precisos produtos publicados com fotografia em pelo menos três papéis (parte de cima, calças e calçado) e cores reconhecíveis."}
        </p>
      ) : (
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {list.map((s, i) => {
            const ordered = sortByRole(s.items);
            const layouts = autoLayout(ordered);
            const pieces: BoardPiece[] = ordered.flatMap((it, k) => {
              const p = catalog.find((x) => x.id === it.productId);
              const cut = p ? cutoutFor(p) : undefined;
              const image = cut ?? (p ? productPhotos(p)[0] : undefined);
              return p && image
                ? [{ key: `${i}-${k}`, productId: p.id, slug: p.slug, title: p.title, price: Number(p.price), image, color: it.color, layout: { ...layouts[k]!, cutout: !!cut } }]
                : [];
            });
            return (
              <div key={i}>
                <OutfitBoard title={s.title} background={s.palette.includes("hocolate") ? "areia" : "cinza"} pieces={pieces} />
                <p className="mt-2 flex items-center gap-2 font-medium">
                  {paletteByName(s.palette) && <Swatches palette={paletteByName(s.palette)!} />}
                  {s.title}
                </p>
                {paletteByName(s.palette) && <p className="text-xs text-muted-foreground">{paletteByName(s.palette)!.mood}</p>}
                <p className="text-xs text-muted-foreground">{pieces.map((p) => `${p.title}${p.color ? ` (${p.color})` : ""}`).join(" · ")}</p>
                <Button size="sm" className="mt-2" onClick={() => onUse(s)}>
                  Usar esta sugestão
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

function Editor({
  draft,
  setDraft,
  catalog,
  onDone,
}: {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft | null>>;
  catalog: Product[];
  onDone: () => void;
}) {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string | null>(draft.pieces[0]?.key ?? null);
  const [cutting, setCutting] = useState<string | null>(null);
  const [composing, setComposing] = useState<string | null>(null);
  // Recorte grátis no navegador: lê a foto pelo servidor, tira o fundo aqui e guarda o PNG
  // (fica também no produto, para a loja e para os próximos conjuntos).
  const cutOut = async (key: string, productId: string, image: string) => {
    if (!image) return;
    setCutting(key);
    try {
      const { url } = (await processProductPhoto(productId, image, { force: "recorte" })) as { url: string };
      setDraft((d) =>
        d && {
          ...d,
          pieces: d.pieces.map((p) => (p.key === key ? { ...p, image: url, layout: { ...p.layout, cutout: true } } : p)),
        },
      );
      toast.success("Fundo removido. Confirme o resultado no quadro.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível remover o fundo.");
    } finally {
      setCutting(null);
    }
  };
  /**
   * Cria a imagem do conjunto: tira o fundo às peças que ainda o têm, dispõe-nas pelas proporções
   * reais (como um flat-lay) e desenha a imagem final com o fundo escolhido.
   */
  const compose = async () => {
    if (draft.pieces.length < 2) {
      toast.error("Escolha pelo menos 2 peças.");
      return;
    }
    // Para não sobrepor edições feitas enquanto a composição corre.
    const startedWith = `${draft.background}|${draft.pieces.map((p) => `${p.key}:${p.productId}`).join(",")}`;
    try {
      const ready: Piece[] = [];
      const skipped: string[] = [];
      const left: Piece[] = [];
      for (const [i, pc] of draft.pieces.entries()) {
        const p = productOf(pc.productId);
        if (!p) continue;
        setComposing(`A preparar ${i + 1} de ${draft.pieces.length}: ${p.title}`);
        // Num flat-lay só entram peças sem fundo: nunca a fotografia original com pessoa ou cenário.
        let image = isStoredCutout(pc.image) ? pc.image : draftCutoutFor(p, pc.image);
        if (!image) {
          const usable = productOnlyPhotos(p);
          const source = usable.includes(pc.image) ? pc.image : usable[0];
          if (!source) {
            skipped.push(p.title);
            left.push(pc);
            continue;
          }
          const onStatus = (m: string) => setComposing(`${p.title}: ${m}`);
          try {
            image = ((await processProductPhoto(p.id, source, { force: "recorte", onStatus })) as { url: string }).url;
          } catch (err) {
            // A Replicate falhou (limite de pedidos, fotografia ilegível…): recorta grátis aqui no navegador.
            // Se o navegador vir uma pessoa na foto, a peça fica fora da composição (a IA trata dela).
            console.warn("Recorte na Replicate falhou; a usar o navegador.", err);
            image = (await processProductPhoto(p.id, source, { engine: "navegador", onStatus })).url;
          }
          if (!image) {
            skipped.push(p.title);
            left.push(pc);
            continue;
          }
        }
        ready.push({ ...pc, image, layout: { ...pc.layout, cutout: true } });
      }
      if (skipped.length)
        toast.warning(
          `Ficaram fora da composição (só têm fotografias com pessoa): ${skipped.join(", ")}. A fotografia com IA inclui-as sem pessoa.`,
        );
      if (!ready.length) throw new Error("É precisa pelo menos 1 peça com fotografia só do produto.");
      setComposing("A compor a imagem…");
      const { imageSize } = await import("@/lib/cutout");
      // As peças de fora também recebem um lugar: fica vazio na composição e a IA põe lá a peça.
      const all = [...ready, ...left];
      const sizes = await Promise.all(all.map((pc) => imageSize(pc.image).catch(() => ({ width: 3, height: 4 }))));
      const withRole = all.map((pc, i) => ({ pc, role: roleOf(productOf(pc.productId) ?? {}), aspect: sizes[i]!.width / Math.max(1, sizes[i]!.height) }));
      const ordered = sortByRole(withRole);
      const layouts = fitLayout(ordered);
      // A zona sobre a fotografia por IA não depende da composição: fica como está.
      const pieces = ordered.map((o, i) => ({ ...o.pc, layout: { ...layouts[i]!, zone: o.pc.layout.zone } }));
      const outside = new Set(left.map((pc) => pc.key));
      const { renderOutfit } = await import("@/lib/outfit-render");
      const png = await renderOutfit(draft.background, pieces.filter((pc) => !outside.has(pc.key)));
      const { url } = await saveCutout({ data: { productId: "conjuntos", png } });
      // Nova composição: a fotografia por IA anterior deixa de corresponder às posições.
      // As peças que ficaram fora da composição continuam no conjunto (e vão para «Fotografar com IA»).
      let stale = false;
      setDraft((d) => {
        if (!d) return d;
        if (`${d.background}|${d.pieces.map((p) => `${p.key}:${p.productId}`).join(",")}` !== startedWith) {
          stale = true;
          return d;
        }
        // A fotografia por IA não depende da composição: fica como está.
        return { ...d, pieces, cover: url };
      });
      if (stale) toast.warning("O conjunto mudou enquanto a imagem era criada. Carregue de novo em «Criar imagem do conjunto».");
      else toast.success("Composição criada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível criar a imagem.");
    } finally {
      setComposing(null);
    }
  };
  /**
   * Fotografia por IA a partir das fotografias originais dos produtos (o Nano Banana tira-as das fotos com
   * pessoa ou cabide e arruma-as como um estilista). Fica por verificar até ser aprovada.
   */
  const [shooting, setShooting] = useState<"" | "flatlay" | "modelo">("");
  const piecesSig = (pcs: Piece[]) => pcs.map((p) => `${p.key}:${p.productId}`).join(",");
  /** Fotografia original do produto por trás de cada peça (não o recorte). */
  const originalPhoto = (pc: Piece) => {
    const p = productOf(pc.productId);
    if (pc.image && !isStoredCutout(pc.image) && !/\/outfit-cutouts\//.test(pc.image)) return pc.image;
    if (!p) return "";
    const fromCutout = Object.entries(cutoutMap(p)).find(([, e]) => e?.url === pc.image)?.[0];
    return fromCutout || productPhotos(p)[0] || "";
  };
  /** Peças com fotografia que vão para a IA, pela ordem do conjunto (no máximo 8). */
  const shotPieces = () => draft.pieces.filter((pc) => /^https:\/\//.test(originalPhoto(pc))).slice(0, 8);
  const itemOf = (pc: Piece) => {
    const p = productOf(pc.productId);
    return { title: p?.title ?? "Produto", kind: p ? p.garment_type || ROLE_LABEL[roleOf(p)] : undefined };
  };
  /**
   * Encontra cada peça na fotografia por IA (zonas clicáveis) e aponta o que lá aparece sem estar no conjunto.
   * Corre sozinho depois de cada fotografia nova; o botão «Detetar peças» repete.
   */
  const [detecting, setDetecting] = useState(false);
  const [check, setCheck] = useState<(Detection & { ignored: string[] }) | null>(null);
  const detect = async (photo = draft.aiImage, base = draft.pieces) => {
    const used = base.filter((pc) => /^https:\/\//.test(originalPhoto(pc))).slice(0, 8);
    if (!photo || !used.length) return;
    setDetecting(true);
    try {
      const candidates = live.filter((p) => !base.some((pc) => pc.productId === p.id)).slice(0, 60);
      const [{ text }, size] = await Promise.all([
        locateOutfitPieces({
          data: {
            photo,
            references: used.map(originalPhoto),
            items: used.map(itemOf),
            catalog: candidates.map((p) => ({ title: p.title, kind: p.garment_type || ROLE_LABEL[roleOf(p)] })),
          },
        }),
        import("@/lib/cutout").then(({ imageSize }) => imageSize(photo)).catch(() => ({ width: 4, height: 5 })),
      ]);
      const found = parseDetection(text, used.map((pc) => pc.key), candidates.map((p) => p.id));
      const aspect = size.width / Math.max(1, size.height);
      for (const k of Object.keys(found.zones)) found.zones[k] = imageToBoard(found.zones[k]!, aspect);
      for (const x of found.extras) if (x.zone) x.zone = imageToBoard(x.zone, aspect);
      let stale = false;
      setDraft((d) => {
        if (!d || d.aiImage !== photo) {
          stale = true;
          return d;
        }
        return {
          ...d,
          pieces: d.pieces.map((pc) => {
            const z = found.zones[pc.key];
            if (z) return { ...pc, layout: { ...pc.layout, zone: z } };
            // Não encontrada: tira a zona automática antiga (a posta à mão fica).
            const old = zoneOf(pc.layout);
            return { ...pc, layout: { ...pc.layout, h: undefined, zone: old?.origem === "mao" ? old : undefined } };
          }),
        };
      });
      if (stale) return;
      // Peças que nem foram enviadas (mais de 8 ou sem fotografia) também contam como por encontrar.
      const missing = [...found.missing, ...base.filter((pc) => !used.includes(pc)).map((pc) => pc.key)];
      setCheck({ ...found, missing, ignored: [] });
      if (found.mismatches.length) toast.warning("Há peças diferentes do produto na fotografia. Veja a lista por baixo da fotografia.");
      else if (found.extras.length) toast.warning("A fotografia tem peças que não estão no conjunto. Veja a lista por baixo da fotografia.");
      else if (missing.length) toast.warning("Há peças que não encontrei na fotografia. Veja a lista por baixo da fotografia.");
      else toast.success("Zonas clicáveis colocadas sobre cada peça.");
    } catch (e) {
      toast.error(e instanceof Error ? `Não foi possível detetar as peças: ${e.message}` : "Não foi possível detetar as peças.");
    } finally {
      setDetecting(false);
    }
  };

  const reshoot = async (mode: "flatlay" | "modelo") => {
    const used = shotPieces();
    if (used.length < 2) {
      toast.error("São precisas pelo menos 2 peças com fotografia.");
      return;
    }
    if (used.length < draft.pieces.length)
      toast.warning("Só entram as peças com fotografia (no máximo 8). As outras não vão aparecer na fotografia.");
    const sig = piecesSig(draft.pieces);
    setShooting(mode);
    setCheck(null);
    let photo = "";
    try {
      const { url } = await reshootOutfit({
        data: {
          references: used.map(originalPhoto),
          mode,
          palette: draft.palette || undefined,
          items: used.map(itemOf),
          gaps: mode === "modelo" ? gaps : [],
        },
      });
      // Se as peças mudaram entretanto, esta fotografia já não lhes corresponde.
      let stale = false;
      setDraft((d) => {
        if (!d || piecesSig(d.pieces) !== sig) {
          stale = true;
          return d;
        }
        // Fotografia nova: as zonas antigas deixam de valer.
        return { ...d, aiImage: url, aiStatus: "pendente", pieces: d.pieces.map((pc) => ({ ...pc, layout: { ...pc.layout, h: undefined, zone: undefined } })) };
      });
      if (stale) toast.warning("As peças mudaram entretanto. Crie a fotografia de novo.");
      else photo = url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível criar a fotografia.");
    } finally {
      setShooting("");
    }
    if (photo) await detect(photo, draft.pieces);
  };
  const [regions, setRegions] = useState(true);
  const live = catalog.filter((p) => p.published);
  const productOf = (id: string) => catalog.find((p) => p.id === id);
  // Modelo vestido: partes do corpo sem produto no conjunto (a IA não as inventa).
  const gaps = lookGaps(draft.pieces.map((pc) => roleOf(productOf(pc.productId) ?? {})));
  // Sobre a fotografia por IA: peças ainda sem zona clicável e peças a mais por resolver.
  const unplaced = draft.aiImage ? draft.pieces.filter((pc) => !zoneOf(pc.layout)) : [];
  const extras = (check?.extras ?? []).filter((x) => !check?.ignored.includes(x.label));
  // Peças encontradas mas diferentes do produto (capuz inventado, gola diferente…), ainda por aceitar.
  const mismatches = (check?.mismatches ?? []).filter((m) => !check?.ignored.includes(`m:${m.key}`) && draft.pieces.some((pc) => pc.key === m.key));
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const setPiece = (key: string, patch: Partial<Piece>) =>
    set({ pieces: draft.pieces.map((p) => (p.key === key ? { ...p, ...patch } : p)) });

  const relayout = (pieces: Piece[]) => {
    const withRole = pieces.map((p) => ({ ...p, role: roleOf(productOf(p.productId) ?? {}) }));
    const ordered = sortByRole(withRole);
    const layouts = autoLayout(ordered);
    return ordered.map(({ role: _r, ...p }, i) => ({ ...p, layout: { ...layouts[i]!, cutout: p.layout.cutout, zone: p.layout.zone } }));
  };
  const add = (p: Product) => {
    const piece: Piece = {
      key: newKey(),
      productId: p.id,
      color: p.color_options?.[0] ?? "",
      size: "",
      image: cutoutFor(p) ?? productPhotos(p)[0] ?? "",
      layout: { x: 10, y: 10, w: 40, r: 0, z: 1, cutout: !!cutoutFor(p) },
    };
    const next = relayout([...draft.pieces, piece]);
    set({ pieces: next });
    setSelected(piece.key);
  };
  /** Peça que a IA pôs na fotografia e que existe na loja: entra no conjunto, já com a zona onde foi vista. */
  const addExtra = (p: Product, x: Detection["extras"][number]) => {
    const piece: Piece = {
      key: newKey(),
      productId: p.id,
      color: p.color_options?.[0] ?? "",
      size: "",
      image: cutoutFor(p) ?? productPhotos(p)[0] ?? "",
      layout: { x: 10, y: 10, w: 40, r: 0, z: 1, cutout: !!cutoutFor(p), zone: x.zone ?? { x: 35, y: 35, w: 30, h: 30, origem: "mao" } },
    };
    set({ pieces: relayout([...draft.pieces, piece]) });
    setSelected(piece.key);
    setCheck((c) => c && { ...c, ignored: [...c.ignored, x.label] });
    toast.success(`«${p.title}» acrescentado ao conjunto. Confirme que é mesmo esta peça e ajuste a zona se for preciso.`);
  };

  const pieces: BoardPiece[] = draft.pieces.flatMap((pc) => {
    const p = productOf(pc.productId);
    return p && pc.image
      ? [{ key: pc.key, productId: p.id, slug: p.slug, title: p.title, price: Number(p.price), image: pc.image, color: pc.color, layout: pc.layout }]
      : [];
  });
  const current = draft.pieces.find((p) => p.key === selected);
  const currentProduct = current ? productOf(current.productId) : undefined;
  const results = live
    .filter((p) => !draft.pieces.some((x) => x.productId === p.id))
    .filter((p) => !q.trim() || `${p.title} ${p.category} ${p.garment_type}`.toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 12);

  const save = useMutation({
    // A base de dados só deixa mexer nas peças com o conjunto em rascunho: grava tudo em rascunho
    // e só no fim muda o estado para publicado (é aí que se valida que as peças estão à venda).
    mutationFn: async (target: Draft["status"] = draft.status) => {
      if (draft.title.trim().length < 2) throw new Error("Dê um nome ao conjunto.");
      if (draft.pieces.length < 2) throw new Error("Um conjunto precisa de pelo menos 2 peças.");
      const outfits = supabase.from("editorial_outfits" as any) as any;
      const base = {
        title: draft.title.trim(),
        description: draft.description.trim() || null,
        status: "draft" as const,
      };
      const extra = {
        background: draft.background,
        gender: draft.gender || null,
        palette: draft.palette || null,
        cover_url: draft.cover || null,
        ai_image_url: draft.aiImage || null,
        ai_status: draft.aiImage ? draft.aiStatus || "pendente" : null,
      };
      let id = draft.id;
      const write = async (row: Record<string, unknown>) =>
        id
          ? outfits.update(row).eq("id", id).select("id").single()
          : outfits.insert({ ...row, slug: `${slugifyOutfit(draft.title)}-${newKey().slice(0, 4)}` }).select("id").single();
      let r = await write({ ...base, ...extra });
      // Base de dados sem as colunas novas (migration por aplicar): grava o essencial.
      // Base de dados sem as colunas mais recentes: grava sem elas.
      if (r.error && /ai_image_url|ai_status/i.test(r.error.message)) {
        const { ai_image_url: _a, ai_status: _s, ...rest } = extra;
        r = await write({ ...base, ...rest });
      }
      if (r.error && /cover_url/i.test(r.error.message)) {
        const { cover_url: _c, ai_image_url: _a, ai_status: _s, ...rest } = extra;
        r = await write({ ...base, ...rest });
      }
      if (r.error && /background|gender|palette|column/i.test(r.error.message)) r = await write(base);
      if (r.error) throw new Error(r.error.message);
      id = r.data.id as string;
      const items = supabase.from("editorial_outfit_items" as any) as any;
      const { error: d } = await items.delete().eq("outfit_id", id);
      if (d) throw new Error(d.message);
      const rows = draft.pieces.map((p, position) => ({
        outfit_id: id,
        product_id: p.productId,
        position,
        color: p.color || null,
        size: p.size || null,
      }));
      let ins = await items.insert(rows.map((row, i) => ({ ...row, image_url: draft.pieces[i]!.image || null, layout: draft.pieces[i]!.layout })));
      if (ins.error && /image_url|layout|column/i.test(ins.error.message)) ins = await items.insert(rows);
      if (ins.error) throw new Error(ins.error.message);
      if (target === "published") {
        const pub = await outfits.update({ status: "published" }).eq("id", id);
        if (pub.error) throw new Error(`Guardado como rascunho, mas não publicado: ${publishError(pub.error.message)}`);
      }
      return target;
    },
    onSuccess: (target) => {
      toast.success(target === "published" ? "Conjunto publicado na loja." : "Rascunho guardado.");
      if (target === "published" && draft.aiImage && draft.aiStatus !== "aprovado")
        toast.info("A fotografia por IA ainda não está aprovada: a loja mostra a composição até a aprovar.");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const total = pieces.reduce((t, p) => t + p.price, 0);

  return (
    <Panel className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
        <h2 className="text-xl">{draft.id ? "Editar conjunto" : "Novo conjunto"}</h2>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setDraft(null)}>
            Cancelar
          </Button>
          <Button variant="outline" onClick={() => save.mutate(draft.status)} disabled={save.isPending}>
            {save.isPending ? "A guardar…" : draft.status === "published" ? "Guardar" : "Guardar rascunho"}
          </Button>
          {draft.status !== "published" && (
            <Button onClick={() => save.mutate("published")} disabled={save.isPending}>
              Publicar na loja
            </Button>
          )}
        </div>
      </div>
      <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div>
          <OutfitBoard
            title={draft.title || "Conjunto"}
            background={draft.background}
            pieces={pieces}
            editable
            selected={selected}
            onSelect={setSelected}
            onMove={(key, layout) =>
              // Mexer nas peças depois de aprovar a fotografia obriga a verificar outra vez.
              set({
                pieces: draft.pieces.map((p) => (p.key === key ? { ...p, layout } : p)),
                ...(draft.aiStatus === "aprovado" ? { aiStatus: "pendente" as const } : {}),
              })
            }
            className="mx-auto max-w-[560px]"
          />
          <p className="mx-auto mt-2 max-w-[560px] text-xs text-muted-foreground">
            Arraste as peças para as posicionar. {pieces.length} peças · {euro(total)}
          </p>
          <div className="mx-auto mt-4 max-w-[560px] border p-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" onClick={compose} disabled={!!composing || draft.pieces.length < 2}>
                {composing ? "A criar…" : draft.cover ? "Compor de novo" : "Composição sem IA"}
              </Button>
              <p className="min-w-0 flex-1 text-xs text-muted-foreground" role="status" aria-live="polite">
                {composing ??
                  "Sem IA: tira o fundo às peças e junta-as numa composição com o fundo escolhido. Para uma fotografia de estilista, use os botões de IA abaixo."}
              </p>
            </div>
            <div className="mt-4 border-t pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" onClick={() => reshoot("flatlay")} disabled={!!shooting || !!composing || draft.pieces.length < 2}>
                  {shooting === "flatlay" ? "A criar… (até 1 min)" : "Fotografia flat lay com IA"}
                </Button>
                <Button type="button" variant="outline" onClick={() => reshoot("modelo")} disabled={!!shooting || !!composing || draft.pieces.length < 2}>
                  {shooting === "modelo" ? "A criar… (até 1 min)" : "Modelo vestido com IA"}
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                A IA recebe as fotografias originais dos produtos (mesmo com pessoa ou cabide) e cria uma fotografia nova em 4:5, como um
                estilista (cerca de 4 cêntimos). Só entram as peças do conjunto: a IA não pode acrescentar nenhuma. Depois, as zonas
                clicáveis são colocadas sozinhas sobre cada peça (mais cerca de 1 cêntimo).
              </p>
              {gaps.length > 0 && draft.pieces.length >= 2 && (
                <div className="mt-2 border border-dashed p-2 text-xs">
                  <p>
                    Para o modelo vestido, o conjunto não tem {gaps.map((g) => GAP_LABEL[g]).join(" nem ")}. A IA não inventa peças: a fotografia
                    fica enquadrada sem essa parte do corpo. Se quiser, acrescente um produto da loja:
                  </p>
                  <ul className="mt-1 flex flex-wrap gap-1">
                    {gaps.flatMap((g) =>
                      gapCandidates(g, live, draft.pieces.map((pc) => pc.productId), paletteByName(draft.palette)).map((p) => (
                        <li key={p.id}>
                          <Button type="button" size="sm" variant="outline" onClick={() => add(p)}>
                            + {p.title}
                          </Button>
                        </li>
                      )),
                    )}
                  </ul>
                </div>
              )}
              {draft.aiImage && (
                <div className="mt-3">
                  <div className="mx-auto max-w-[420px]">
                    <OutfitBoard
                      title={draft.title || "Conjunto"}
                      background={draft.background}
                      pieces={pieces}
                      photo={draft.aiImage}
                      showRegions={regions}
                      editable
                      selected={selected}
                      onSelect={setSelected}
                      onMove={(key, layout) => set({ pieces: draft.pieces.map((p) => (p.key === key ? { ...p, layout } : p)) })}
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      Fotografia por IA · {draft.aiStatus === "aprovado" ? "aprovada" : draft.aiStatus === "rejeitado" ? "rejeitada" : "por verificar"} ·{" "}
                      <a href={safeHref(draft.aiImage)} target="_blank" rel="noopener" className="underline">
                        Abrir imagem
                      </a>
                    </p>
                  </div>
                  <label className="mt-2 flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={regions} onChange={(e) => setRegions(e.target.checked)} />
                    Mostrar o contorno das peças: clique numa peça, arraste-a para cima dela na fotografia e use a pega do canto para a redimensionar (são as zonas clicáveis da loja)
                  </label>
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                    <li>Cada peça é o mesmo produto (cor, padrão, logótipo, botões)?</li>
                    <li>Os contornos tracejados estão em cima da peça certa?</li>
                    <li>Não apareceu nem desapareceu nenhuma peça?</li>
                  </ul>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button type="button" size="sm" variant="outline" disabled={detecting || !!shooting} onClick={() => detect()}>
                      {detecting ? "A procurar as peças na fotografia…" : "Detetar peças na fotografia"}
                    </Button>
                  </div>
                  {unplaced.length > 0 && (
                    <div className="mt-2 border border-amber-500/60 p-2 text-xs" role="status">
                      <p className="font-medium">Sem zona clicável (não encontradas na fotografia):</p>
                      <ul className="mt-1 space-y-1">
                        {unplaced.map((pc) => (
                          <li key={pc.key} className="flex flex-wrap items-center gap-2">
                            <span>{productOf(pc.productId)?.title ?? "Produto"}</span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setPiece(pc.key, { layout: { ...pc.layout, zone: { x: 35, y: 35, w: 30, h: 30, origem: "mao" } } });
                                setSelected(pc.key);
                              }}
                            >
                              Pôr a zona à mão
                            </Button>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1 text-muted-foreground">Se a peça não aparece mesmo na fotografia, crie a fotografia de novo.</p>
                    </div>
                  )}
                  {mismatches.length > 0 && (
                    <div className="mt-2 border border-destructive/60 p-2 text-xs" role="alert">
                      <p className="font-medium">Peças diferentes do produto verdadeiro:</p>
                      <ul className="mt-1 space-y-1">
                        {mismatches.map((m) => {
                          const pc = draft.pieces.find((x) => x.key === m.key);
                          return (
                            <li key={m.key} className="flex flex-wrap items-center gap-2">
                              <span>
                                {productOf(pc?.productId ?? "")?.title ?? "Produto"}: <span className="text-muted-foreground">{m.diff}</span>
                              </span>
                              <Button type="button" size="sm" variant="ghost" onClick={() => setCheck((c) => c && { ...c, ignored: [...c.ignored, `m:${m.key}`] })}>
                                Está igual (ignorar)
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                      <p className="mt-1 text-muted-foreground">A loja não pode mostrar uma peça diferente da que vende: crie a fotografia de novo.</p>
                    </div>
                  )}
                  {extras.length > 0 && (
                    <div className="mt-2 border border-destructive/60 p-2 text-xs" role="alert">
                      <p className="font-medium">A fotografia mostra peças que não estão no conjunto:</p>
                      <ul className="mt-1 space-y-1">
                        {extras.map((x) => {
                          const p = x.productId ? live.find((l) => l.id === x.productId) : undefined;
                          return (
                            <li key={x.label} className="flex flex-wrap items-center gap-2">
                              <span>{x.label}</span>
                              {p ? (
                                <Button type="button" size="sm" variant="outline" onClick={() => addExtra(p, x)}>
                                  Acrescentar «{p.title}» ao conjunto
                                </Button>
                              ) : (
                                <span className="text-muted-foreground">não há produto da loja igual</span>
                              )}
                              <Button type="button" size="sm" variant="ghost" onClick={() => setCheck((c) => c && { ...c, ignored: [...c.ignored, x.label] })}>
                                Não é uma peça (ignorar)
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                      <p className="mt-1 text-muted-foreground">
                        Uma peça que não se vende não pode ficar na fotografia: crie a fotografia de novo, ou acrescente o produto da loja
                        correspondente (fica identificado e clicável).
                      </p>
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={draft.aiStatus === "aprovado" || unplaced.length > 0 || extras.length > 0 || mismatches.length > 0 || detecting}
                      title={unplaced.length || extras.length || mismatches.length ? "Resolva primeiro as peças sem zona, diferentes ou a mais" : undefined}
                      onClick={() => set({ aiStatus: "aprovado" })}
                    >
                      Aprovar fotografia
                    </Button>
                    <Button type="button" size="sm" variant="outline" disabled={draft.aiStatus === "rejeitado"} onClick={() => set({ aiStatus: "rejeitado" })}>
                      Rejeitar (a loja usa a composição)
                    </Button>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">A decisão fica gravada ao carregar em «Guardar».</p>
                </div>
              )}
            </div>
            {draft.cover && (
              <div className="mt-3 flex items-start gap-3">
                <img src={draft.cover} alt={`Imagem do conjunto ${draft.title}`} className="w-40 border" />
                <div className="space-y-1 text-xs">
                  <p>Imagem pronta para redes sociais e partilha (1200×1500).</p>
                  <a href={safeHref(draft.cover)} target="_blank" rel="noopener" className="underline">
                    Abrir imagem
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="space-y-5 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="o-t">Nome</Label>
              <input id="o-t" value={draft.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} className="mt-1 h-10 w-full border bg-card px-3" placeholder="Ex.: Chocolate e creme" />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="o-d">Descrição curta</Label>
              <input id="o-d" value={draft.description} maxLength={200} onChange={(e) => set({ description: e.target.value })} className="mt-1 h-10 w-full border bg-card px-3" placeholder="Ex.: Malha e calças de corte direito para o dia a dia." />
            </div>
            <div>
              <Label htmlFor="o-b">Fundo</Label>
              <select id="o-b" value={draft.background} onChange={(e) => set({ background: e.target.value as BackgroundKey })} className="mt-1 h-10 w-full border bg-card px-3">
                {Object.entries(BACKGROUNDS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="o-s">Estado</Label>
              <select id="o-s" value={draft.status} onChange={(e) => set({ status: e.target.value as Draft["status"] })} className="mt-1 h-10 w-full border bg-card px-3">
                <option value="draft">Rascunho</option>
                <option value="published">Publicado na loja</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <PaletteField value={draft.palette} colors={draft.pieces.map((p) => p.color)} onChange={(palette) => set({ palette })} />
            </div>
          </div>

          <fieldset>
            <legend className="font-medium">Peças ({draft.pieces.length})</legend>
            <ul className="mt-2 divide-y border">
              {draft.pieces.map((pc) => {
                const p = productOf(pc.productId);
                return (
                  <li key={pc.key}>
                    <button
                      type="button"
                      onClick={() => setSelected(pc.key)}
                      aria-pressed={selected === pc.key}
                      className={`flex w-full items-center gap-3 px-3 py-2 text-left ${selected === pc.key ? "bg-[var(--plate)]" : ""}`}
                    >
                      {pc.image && <img src={pc.image} alt="" className="h-10 w-10 object-cover" />}
                      <span className="min-w-0 flex-1 truncate">{p?.title ?? "Produto removido"}</span>
                      <span className="text-xs text-muted-foreground">{p ? ROLE_LABEL[roleOf(p)] : ""}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="outline" type="button" onClick={() => set({ pieces: relayout(draft.pieces) })} disabled={draft.pieces.length < 1}>
                Reorganizar automaticamente
              </Button>
            </div>
          </fieldset>

          {current && currentProduct && (
            <fieldset className="space-y-3 border p-3">
              <legend className="px-1 font-medium">{currentProduct.title}</legend>
              <div>
                <p className="text-xs text-muted-foreground">Fotografia (escolha a de fundo mais limpo)</p>
                <ul className="mt-1 grid grid-cols-6 gap-1">
                  {productPhotos(currentProduct).map((u) => (
                    <li key={u}>
                      <button
                        type="button"
                        onClick={() => setPiece(current.key, { image: u })}
                        aria-pressed={current.image === u}
                        className={`block aspect-square w-full overflow-hidden border-2 ${current.image === u ? "border-foreground" : "border-transparent"}`}
                      >
                        <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
                      </button>
                    </li>
                  ))}
                </ul>
                <input
                  value={productPhotos(currentProduct).includes(current.image) ? "" : current.image}
                  onChange={(e) => /^https:\/\/\S+$/.test(e.target.value.trim()) && setPiece(current.key, { image: e.target.value.trim() })}
                  placeholder="Ou cole o endereço https:// de uma fotografia sem fundo (PNG)"
                  className="mt-2 h-9 w-full border bg-card px-2 text-xs"
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    disabled={!current.image || cutting !== null}
                    aria-busy={cutting === current.key}
                    onClick={() => cutOut(current.key, currentProduct.id, current.image)}
                  >
                    {cutting === current.key ? "A remover o fundo…" : "Remover fundo"}
                  </Button>
                  <span className="text-xs text-muted-foreground">Grátis, no seu navegador. A primeira vez demora uns segundos.</span>
                </div>
                <label className="mt-2 flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={!!current.layout.cutout} onChange={(e) => setPiece(current.key, { layout: { ...current.layout, cutout: e.target.checked } })} />
                  Fotografia sem fundo (recorte): mostrar sombra
                </label>
              </div>
              {(currentProduct.color_options ?? []).length > 0 && (
                <div>
                  <Label htmlFor="o-c">Cor neste conjunto</Label>
                  <div className="mt-1 flex items-center gap-2">
                    {current.color && <ColorDot color={current.color} size={16} />}
                    <select id="o-c" value={current.color} onChange={(e) => setPiece(current.key, { color: e.target.value })} className="h-9 w-full border bg-card px-2">
                      {(currentProduct.color_options ?? []).map((c) => (
                        <option key={c} value={c}>
                          {paletteByName(draft.palette) &&
                          colorInPalette(paletteByName(draft.palette)!, c)
                            ? `✓ ${c}`
                            : c}
                        </option>
                      ))}
                    </select>
                  </div>
                  {paletteByName(draft.palette) && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      ✓ = cor da paleta «{draft.palette}» (preto e branco servem sempre).
                    </p>
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs">
                  Tamanho no quadro ({Math.round(current.layout.w)}%)
                  <input type="range" min={10} max={80} value={current.layout.w} onChange={(e) => setPiece(current.key, { layout: { ...current.layout, w: Number(e.target.value) } })} className="w-full" />
                </label>
                <label className="text-xs">
                  Rotação ({current.layout.r}°)
                  <input type="range" min={-25} max={25} value={current.layout.r} onChange={(e) => setPiece(current.key, { layout: { ...current.layout, r: Number(e.target.value) } })} className="w-full" />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" type="button" onClick={() => setPiece(current.key, { layout: { ...current.layout, z: Math.max(...draft.pieces.map((p) => p.layout.z)) + 1 } })}>
                  Trazer para a frente
                </Button>
                <Button size="sm" variant="outline" type="button" onClick={() => setPiece(current.key, { layout: { ...current.layout, z: Math.min(...draft.pieces.map((p) => p.layout.z)) - 1 } })}>
                  Enviar para trás
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  type="button"
                  className="text-destructive"
                  onClick={() => {
                    set({ pieces: draft.pieces.filter((p) => p.key !== current.key) });
                    setSelected(null);
                  }}
                >
                  Retirar do conjunto
                </Button>
              </div>
            </fieldset>
          )}

          <div>
            <Label htmlFor="o-q">Acrescentar produto</Label>
            <input id="o-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar por nome ou categoria" className="mt-1 h-9 w-full border bg-card px-2" />
            <ul className="mt-2 max-h-64 divide-y overflow-auto border">
              {results.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => add(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-[var(--plate)]">
                    {productPhotos(p)[0] && <img src={productPhotos(p)[0]} alt="" loading="lazy" className="h-9 w-9 object-cover" />}
                    <span className="min-w-0 flex-1 truncate">{p.title}</span>
                    <span className="text-xs text-muted-foreground">{p.garment_type ?? p.category}</span>
                  </button>
                </li>
              ))}
              {results.length === 0 && <li className="px-3 py-2 text-muted-foreground">Nenhum produto publicado encontrado.</li>}
            </ul>
          </div>
        </div>
      </div>
      <Preview3DSection
        pieces={pieces.map((pc) => {
          const p = productOf(pc.productId);
          return {
            productId: pc.productId,
            role: roleOf(p ?? {}),
            title: pc.title,
            color: pc.color,
            image: pc.image,
            photo: p ? productPhotos(p)[0] : null,
            category: p?.category,
            garment_type: p?.garment_type,
            description: p?.description,
          };
        })}
      />
    </Panel>
  );
}

/**
 * Manequim 3D rotativo vestido com as peças do conjunto (moldes por tipo, corte e tecido) e
 * comparação de cada peça com a fotografia original. Só carrega o Three.js quando se abre.
 */
function Preview3DSection({ pieces }: { pieces: ComparablePiece[] }) {
  const [open, setOpen] = useState(false);
  const [compare, setCompare] = useState(false);
  const reviewsQ = useGarmentReviews(open ? pieces.map((p) => p.productId) : []);
  const reviews = reviewsQ.data?.reviews ?? {};
  // Correções guardadas pelo administrador entram no manequim do conjunto.
  const withOverrides = pieces.map((p) => {
    const r = reviews[p.productId];
    return r ? { ...p, override: { kind: r.kind, fit: r.fit, material: r.material } } : p;
  });
  const { outfit, skipped } = dressMannequin(withOverrides);
  const worn = SLOT_ORDER.flatMap((s) => (outfit[s] ? [outfit[s]!] : []));
  return (
    <details className="border-t" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer select-none px-5 py-3 text-sm">Manequim 3D rotativo</summary>
      <div className="space-y-4 px-5 pb-5">
        <div className="mx-auto max-w-[380px]">{open && <Mannequin3DPreview outfit={outfit} />}</div>
        {worn.length > 0 ? (
          <table className="mx-auto w-full max-w-3xl text-left text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 pr-2 font-normal">Peça</th>
                <th className="py-1 pr-2 font-normal">Reconhecida como</th>
                <th className="py-1 pr-2 font-normal">Corte</th>
                <th className="py-1 pr-2 font-normal">Material</th>
                <th className="py-1 font-normal">Estado</th>
              </tr>
            </thead>
            <tbody>
              {worn.map((g) => (
                <tr key={g.slot} className="border-t align-top">
                  <td className="py-1 pr-2">{g.title}</td>
                  <td className="py-1 pr-2">
                    {KIND_LABEL[g.profile.kind]} <span className="text-muted-foreground">({Math.round(g.profile.confidence * 100)}%)</span>
                  </td>
                  <td className="py-1 pr-2">
                    {FIT_LABEL[g.fit]}
                    {g.profile.fitEstimated ? <span className="text-muted-foreground"> · estimado</span> : null}
                  </td>
                  <td className="py-1 pr-2">
                    {g.profile.materials.map((m) => MATERIAL_LABEL[m]).join(" + ") || "—"}
                    {g.profile.materialSource !== "fabricante" && <span className="text-muted-foreground"> · {g.profile.materialSource === "nome" ? "pelo nome" : "não confirmado"}</span>}
                  </td>
                  <td className="py-1">
                    <StatusBadge status={finalStatus(g.match.status, g.productId ? reviews[g.productId] : null)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-center text-xs text-muted-foreground">Junte peças ao conjunto para as ver vestidas no manequim.</p>
        )}
        <p className="mx-auto max-w-3xl text-xs text-muted-foreground">
          Cada peça usa o molde do seu tipo (gola, carcela, botões, cós, bolsos, sola…), o corte e o tecido indicados pelo fornecedor. É uma representação aproximada: padrões, logótipos e bordados não são reproduzidos, e nada é acrescentado ao que foi escolhido para o conjunto.
          {skipped.length > 0 && ` Fora do manequim: ${skipped.map((p) => `${p.title} (${ROLE_PART[p.role]}: ${p.reason})`).join(", ")}.`}
        </p>
        {worn.length > 0 && (
          <div className="mx-auto max-w-3xl">
            <Button size="sm" variant="outline" onClick={() => setCompare((c) => !c)}>
              {compare ? "Fechar comparação" : "Comparar com o produto original"}
            </Button>
            {compare && (
              <div className="mt-3">
                <GarmentComparison pieces={pieces} reviews={reviews} missingTable={!!reviewsQ.data?.missing} />
              </div>
            )}
          </div>
        )}
      </div>
    </details>
  );
}
