// Fluxo completo de uma fotografia no painel: ler → tratar → guardar como "pendente".
// Nada aparece na loja antes de ser aprovado na página Fotografias.
import {
  checkCutout,
  checkFidelity,
  fetchPhotoForCutout,
  replicateCutout,
  reshootProductPhoto,
  saveCutout,
  setPhotoTreatment,
} from "@/lib/cutouts.functions";
import { AI_ORIGIN, type CutoutMap, type PhotoEntry } from "@/lib/photos";

export type Engine = "auto" | "replicate" | "replicate-ia" | "navegador" | "comfyui" | "comfyui-nova";
export type PhotoOutcome = { entry: PhotoEntry; map: Record<string, unknown> };


async function sourceDataUrl(photo: string) {
  return photo.startsWith("data:") ? photo : (await fetchPhotoForCutout({ data: { url: photo } })).dataUrl;
}

// Sem fetch(): a política de segurança da loja não deixa ler endereços data:.
function dataUrlToBlob(d: string) {
  const [head, body = ""] = d.split(",");
  const type = /data:([^;]+)/.exec(head ?? "")?.[1] ?? "image/png";
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export const setEntry = (productId: string, photo: string, value: PhotoEntry | null) =>
  setPhotoTreatment({ data: { productId, photo, value } });

type Check = Awaited<ReturnType<typeof checkCutout>>["check"];

/** Já há uma imagem criada para a mesma cor e vista? Não se paga outra igual. */
export function alreadyReshot(map: CutoutMap, photo: string, view: string, oneColor = false) {
  const cor = map[photo]?.cor;
  // Sem cor indicada num artigo de várias cores, não se sabe se é a mesma.
  if (!cor && !oneColor) return false;
  return Object.entries(map).some(
    ([u, e]) =>
      u !== photo &&
      e.origem === AI_ORIGIN &&
      (e.estado === "pendente" || e.estado === "aprovado") &&
      e.vista === view &&
      (oneColor || e.cor === cor),
  );
}

/** Cria a imagem só da peça e compara-a com as originais; se não for fiel, fica descartada. */
async function reshoot(productId: string, photo: string, view: "frente" | "costas" | "outra", onStatus?: (s: string) => void): Promise<PhotoEntry> {
  onStatus?.("A criar imagem só da peça…");
  const { url } = await reshootProductPhoto({ data: { productId, photo, view } });
  onStatus?.("A comparar com as originais…");
  const { check } = await checkFidelity({ data: { productId, photo, image: url } }).catch(() => ({ check: null }));
  const base = { url, tipo: "recorte", origem: AI_ORIGIN, vista: view } as const;
  if (!check) return { ...base, estado: "pendente", nota: "Sem comparação automática: confirme cada detalhe com a original." };
  if (check.ok) return { ...base, estado: "pendente" };
  return { ...base, estado: "descartado", nota: `Imagem criada diferente do artigo. ${check.reason}`.trim() };
}

/**
 * Tratamento completo: recorta; se a peça não ficar inteira e sozinha, cria uma imagem a partir das
 * fotografias do produto; se essa não for fiel, descarta. Tudo o que serve fica por verificar.
 */
async function autoTreat(productId: string, photo: string, map: CutoutMap, oneColor: boolean, onStatus?: (s: string) => void): Promise<PhotoEntry> {
  onStatus?.("A recortar…");
  const { url, doubtful } = await replicateCutout({ data: { productId, photo } });
  const cut = { url, tipo: "recorte", origem: "replicate" } as const;
  onStatus?.("A verificar o recorte…");
  const check: Check = (await checkCutout({ data: { productId, photo, cutout: url } }).catch(() => ({ check: null }))).check;
  if (!check)
    return { ...cut, estado: "pendente", nota: `Sem verificação automática.${doubtful ? " O recorte parece ter mais do que a peça." : ""}` };
  if (check.kind === "outro") return { ...cut, estado: "descartado", nota: check.reason || "Não mostra o artigo." };
  // Pormenores (gola, fecho, tecido) não têm contorno para recortar: ficam como estão.
  if (check.kind === "detalhe") {
    const before = map[photo];
    return before?.tipo === "fundo" ? before : { tipo: "fundo", estado: "pendente", origem: "original", nota: "Pormenor da peça." };
  }
  if (check.kind === "produto" && check.clean) return { ...cut, estado: "pendente" };
  // Marcas de terceiros não se reproduzem numa imagem nova.
  if (check.brand) return { ...cut, estado: "descartado", nota: "Mostra uma marca de terceiros: não se cria imagem nova." };
  if (alreadyReshot(map, photo, check.view, oneColor))
    return { ...cut, estado: "descartado", nota: "Já há uma imagem criada para esta cor e vista." };
  return reshoot(productId, photo, check.view, onStatus);
}

/**
 * Trata uma fotografia de produto.
 * - auto: recorta, verifica, cria imagem nova se for preciso e descarta o que não serve.
 * - replicate-ia: vai direto à imagem criada a partir das fotografias do produto.
 * - navegador: recorte grátis (U²-Netp); fotos de pessoa são sugeridas como "fica com fundo".
 * - comfyui: recorte com o workflow de remoção de fundo do ComfyUI local (ex.: BiRefNet).
 * - comfyui-nova: imagem nova a partir da fotografia (workflow de geração do ComfyUI).
 * `force: "recorte"` recorta mesmo fotos de pessoa.
 */
export async function processProductPhoto(
  productId: string,
  photo: string,
  opts: { engine?: Engine; map?: CutoutMap; oneColor?: boolean; force?: "recorte"; description?: string; onStatus?: (s: string) => void } = {},
): Promise<PhotoOutcome & { url?: string }> {
  const engine = opts.engine ?? "replicate";
  if (engine === "auto" || engine === "replicate-ia") {
    const map = opts.map ?? {};
    const entry =
      engine === "auto"
        ? await autoTreat(productId, photo, map, !!opts.oneColor, opts.onStatus)
        : await reshoot(productId, photo, (map[photo]?.vista as "frente" | "costas" | undefined) ?? "outra", opts.onStatus);
    const r = await setEntry(productId, photo, entry);
    return { entry, map: r.photo_cutouts, ...(entry.url ? { url: entry.url } : {}) };
  }
  if (engine === "replicate") {
    // Corre no servidor: a fotografia não passa pelo navegador.
    opts.onStatus?.("A recortar com BiRefNet…");
    const { url } = await replicateCutout({ data: { productId, photo } });
    const entry: PhotoEntry = { url, tipo: "recorte", estado: "pendente", origem: "replicate" };
    const r = await setEntry(productId, photo, entry);
    return { entry, map: r.photo_cutouts, url };
  }
  opts.onStatus?.("A ler a fotografia…");
  const src = await sourceDataUrl(photo);

  if (engine === "navegador") {
    const { removeBackground } = await import("@/lib/cutout");
    opts.onStatus?.("A remover o fundo…");
    const cut = await removeBackground(src);
    if (cut.modelLike && opts.force !== "recorte") {
      const entry: PhotoEntry = { tipo: "fundo", estado: "pendente", origem: "navegador" };
      const r = await setEntry(productId, photo, entry);
      return { entry, map: r.photo_cutouts };
    }
    const { url } = await saveCutout({ data: { productId, png: cut.png } });
    const entry: PhotoEntry = { url, tipo: "recorte", estado: "pendente", origem: "navegador" };
    const r = await setEntry(productId, photo, entry);
    return { entry, map: r.photo_cutouts, url };
  }

  const { loadComfy, runComfy } = await import("@/lib/comfy");
  const { normalizeResult } = await import("@/lib/cutout");
  const s = loadComfy();
  const wf = engine === "comfyui" ? s.cutWorkflow : s.genWorkflow;
  if (!wf.trim())
    throw new Error(
      engine === "comfyui"
        ? "Falta o workflow de remoção de fundo do ComfyUI (Fotografias → ComfyUI)."
        : "Falta o workflow de imagem nova do ComfyUI (Fotografias → ComfyUI).",
    );
  // O texto {{descricao}} no workflow recebe o pedido completo (modelo de texto + descrição do produto).
  const prompt = s.genPrompt.replaceAll("{{descricao}}", opts.description ?? "");
  const blob = await runComfy(s.base, wf, dataUrlToBlob(src), prompt, opts.onStatus);
  opts.onStatus?.("A guardar o resultado…");
  const res = await normalizeResult(blob);
  const { url } = await saveCutout({ data: { productId, png: res.png } });
  const entry: PhotoEntry = {
    url,
    tipo: res.transparent ? "recorte" : "foto",
    estado: "pendente",
    origem: engine,
  };
  const r = await setEntry(productId, photo, entry);
  return { entry, map: r.photo_cutouts, url };
}
