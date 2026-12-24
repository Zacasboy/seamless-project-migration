import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin } from "@/lib/admin-guard";
import type { Database } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cutoutMap, parseEntry, productPhotos } from "@/lib/photos";
import { readLimited, safeFetch, safeUrl } from "@/server/safe-fetch";

// Recortes (fotografias sem fundo) para os quadros dos conjuntos.
// O recorte é feito no navegador do administrador; aqui só se lê a fotografia original
// (os sites dos fornecedores não deixam o navegador lê-la diretamente) e se guarda o PNG final.

type StoredEntry =
  | string
  | { tipo: string; estado: string; url?: string; origem?: string; cor?: string; nota?: string; vista?: string };
export type StoredMap = Record<string, StoredEntry>;

export const CUTOUT_BUCKET = "outfit-cutouts";
const MAX_SOURCE = 8 * 1024 * 1024;
const MAX_CUTOUT = 5 * 1024 * 1024;

async function assertAdmin(ctx: Parameters<typeof requireAdmin>[0]) {
  await requireAdmin(ctx);
}

// Só endereços https públicos (sem IPs nem nomes internos).

export const fetchPhotoForCutout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ url: z.string().url().max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const res = await safeFetch(data.url, {
      signal: AbortSignal.timeout(20_000),
      headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/*" },
    });
    if (!res.ok) throw new Error("Não foi possível ler a fotografia.");
    const buf = Buffer.from(await readLimited(res, MAX_SOURCE, "Fotografia demasiado grande (máx. 8 MB)."));
    const { imageType } = await import("@/server/image-type");
    const type = imageType(res.headers.get("content-type"), buf);
    if (!type.startsWith("image/")) throw new Error("Não foi possível ler a fotografia.");
    return { dataUrl: `data:${type};base64,${buf.toString("base64")}` };
  });

export const saveCutout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        productId: z.string().uuid().or(z.string().min(1).max(64)),
        png: z.string().regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).max(Math.ceil(MAX_CUTOUT * 1.4)),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const bytes = Buffer.from(data.png.slice(data.png.indexOf(",") + 1), "base64");
    // Confirma que é mesmo um PNG.
    if (bytes.byteLength > MAX_CUTOUT || bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a")
      throw new Error("Recorte inválido.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const safeId = data.productId.replace(/[^a-zA-Z0-9-]/g, "");
    const path = `${safeId}/${Date.now().toString(36)}.png`;
    const up = await supabaseAdmin.storage.from(CUTOUT_BUCKET).upload(path, bytes, {
      contentType: "image/png",
      cacheControl: "31536000",
      upsert: false,
    });
    if (up.error)
      throw new Error(
        /bucket/i.test(up.error.message)
          ? "Falta criar o espaço de armazenamento dos recortes (migration outfit_cutouts)."
          : "Não foi possível guardar o recorte.",
      );
    return { url: supabaseAdmin.storage.from(CUTOUT_BUCKET).getPublicUrl(path).data.publicUrl };
  });

/**
 * Regista o tratamento de uma fotografia do produto: endereço do recorte, "fundo" (fica como está)
 * ou null (volta a "por tratar"). A fotografia original nunca é apagada.
 */
export const setPhotoTreatment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        productId: z.string().min(1).max(64),
        photo: z.string().regex(/^https:\/\/\S+$/).max(2000),
        value: z.union([
          z.null(),
          z
            .object({
              tipo: z.enum(["recorte", "foto", "fundo"]),
              estado: z.enum(["pendente", "aprovado", "rejeitado", "descartado"]),
              url: z.string().regex(/^https:\/\/\S+$/).max(2000).optional(),
              origem: z.enum(["replicate", "replicate-ia", "navegador", "comfyui", "comfyui-nova", "original"]).optional(),
              cor: z.string().trim().max(80).optional(),
              nota: z.string().trim().max(240).optional(),
              vista: z.enum(["frente", "costas", "outra"]).optional(),
            })
            .refine((v) => v.tipo === "fundo" || !!v.url, "Falta o endereço da imagem."),
        ]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as unknown as SupabaseClient;
    const cur = await db.from("products").select("photo_cutouts").eq("id", data.productId).maybeSingle();
    if (cur.error)
      throw new Error(
        /photo_cutouts/.test(cur.error.message)
          ? "Falta aplicar a atualização da base de dados das fotografias (migration product_cutouts)."
          : "Não foi possível ler o produto.",
      );
    if (!cur.data) throw new Error("Produto não encontrado.");
    const map = { ...((cur.data as { photo_cutouts?: Record<string, unknown> }).photo_cutouts ?? {}) };
    if (data.value === null) delete map[data.photo];
    else {
      // Refazer ou aprovar um recorte não apaga a cor já confirmada; cor vazia retira-a.
      const cor =
        typeof data.value === "object" && data.value.cor !== undefined
          ? data.value.cor
          : parseEntry(map[data.photo])?.cor;
      const { cor: _, ...entry } = parseEntry(data.value)!;
      map[data.photo] = cor ? { ...entry, cor } : entry;
    }
    const up = await db.from("products").update({ photo_cutouts: map }).eq("id", data.productId);
    if (up.error) throw new Error("Não foi possível guardar.");
    return { photo_cutouts: map as StoredMap };
  });

/** Corta à volta da peça e guarda o PNG no armazenamento da loja. */
async function storeCutout(productId: string, raw: Uint8Array, suffix: string) {
  const { cropPng, isPng } = await import("@/server/png-crop");
  if (!isPng(raw)) throw new Error("A Replicate devolveu um formato inesperado (não PNG).");
  const { png, coverage } = cropPng(raw);
  if (png.byteLength > MAX_CUTOUT) throw new Error("Recorte demasiado grande.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const safeId = productId.replace(/[^a-zA-Z0-9-]/g, "");
  const path = `${safeId}/${Date.now().toString(36)}-${suffix}.png`;
  const up = await supabaseAdmin.storage
    .from(CUTOUT_BUCKET)
    .upload(path, png, { contentType: "image/png", cacheControl: "31536000", upsert: false });
  if (up.error) throw new Error("Não foi possível guardar o recorte.");
  return { url: supabaseAdmin.storage.from(CUTOUT_BUCKET).getPublicUrl(path).data.publicUrl, coverage };
}

/**
 * Recorte com BiRefNet na Replicate: corre no servidor, corta à volta da peça e guarda o PNG.
 * Fica "pendente" até ser aprovado em Painel → Fotografias.
 */
export const replicateCutout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({ productId: z.string().min(1).max(64), photo: z.string().regex(/^https:\/\/\S+$/).max(2000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    safeUrl(data.photo);
    const { birefnetCutout } = await import("@/server/replicate");
    const { url, coverage } = await storeCutout(data.productId, await birefnetCutout(data.photo), "birefnet");
    // Peça que ocupa quase toda a foto ou quase nada: provavelmente foto de pessoa/cenário.
    const doubtful = coverage > 0.6 || coverage < 0.02;
    return { url, doubtful };
  });

const PHOTO_ID = z.object({ productId: z.string().min(1).max(64), photo: z.string().regex(/^https:\/\/\S+$/).max(2000) });

/** Produto e fotografia pedidos; recusa endereços que não sejam deste produto. */
async function readProduct(id: string, photo: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const r = await (supabaseAdmin as unknown as SupabaseClient)
    .from("products")
    .select("title,garment_type,color_options,gallery,image_url,image_key,photo_cutouts")
    .eq("id", id)
    .maybeSingle();
  if (r.error || !r.data) throw new Error("Não foi possível ler o produto.");
  const row = r.data as Parameters<typeof cutoutMap>[0] & { title: string; garment_type?: string | null };
  if (!productPhotos(row).includes(photo)) throw new Error("Esta fotografia não é deste produto.");
  return { row, name: [row.title, row.garment_type].filter(Boolean).join(", ") };
}
const isStored = (u: string) => /(^|\.)supabase\.co$/i.test(new URL(u).hostname);

/** Vê se o recorte mostra a peça inteira e sozinha. null = o modelo não respondeu de forma clara. */
export const checkCutout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => PHOTO_ID.extend({ cutout: z.string().url().max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (!isStored(data.cutout)) throw new Error("O recorte tem de estar guardado na loja.");
    const { name } = await readProduct(data.productId, data.photo);
    const { askVision } = await import("@/server/replicate");
    const { cutoutCheckPrompt, parseCutoutCheck } = await import("@/server/photo-prompts");
    return { check: parseCutoutCheck(await askVision(cutoutCheckPrompt(name), [data.photo, data.cutout])) };
  });

/** Fotografias do produto para criar a imagem nova: a pedida, depois as da mesma cor e, no fim, as outras. */
function references(row: Parameters<typeof cutoutMap>[0], photo: string) {
  const map = cutoutMap(row);
  const cor = map[photo]?.cor;
  const others = productPhotos(row).filter((u) => u !== photo && map[u]?.estado !== "descartado");
  const same = cor ? others.filter((u) => map[u]?.cor === cor) : [];
  return { cor, refs: [photo, ...same, ...others.filter((u) => !same.includes(u))].slice(0, 6) };
}

/**
 * Imagem só da peça, criada a partir das fotografias do próprio produto e sem fundo.
 * Fica por comparar com as originais: só vai para a loja depois de aprovada à mão.
 */
export const reshootProductPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => PHOTO_ID.extend({ view: z.enum(["frente", "costas", "outra"]) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { row, name } = await readProduct(data.productId, data.photo);
    const { cor, refs } = references(row, data.photo);
    for (const u of refs) safeUrl(u);
    const { reshootProduct } = await import("@/server/replicate");
    const view = { frente: "front", costas: "back", outra: "other" }[data.view];
    return storeCutout(data.productId, await reshootProduct(refs, name, view, cor), "ia");
  });

/** Compara a imagem criada com as fotografias originais. null = decidir à mão. */
export const checkFidelity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => PHOTO_ID.extend({ image: z.string().url().max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (!isStored(data.image)) throw new Error("A imagem tem de estar guardada na loja.");
    const { row, name } = await readProduct(data.productId, data.photo);
    const { askVision } = await import("@/server/replicate");
    const { fidelityPrompt, parseFidelity } = await import("@/server/photo-prompts");
    const { refs } = references(row, data.photo);
    return { check: parseFidelity(await askVision(fidelityPrompt(name), [data.image, ...refs.slice(0, 4)])) };
  });

const ITEM = z.object({ title: z.string().min(1).max(120), kind: z.string().max(60).optional() });

/**
 * Fotografia do conjunto por IA, a partir das fotografias originais dos produtos (flat lay ou modelo vestido).
 * O resultado fica por verificar: só vai para a loja depois de comparado e aprovado à mão.
 */
export const reshootOutfit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        references: z.array(z.string().regex(/^https:\/\/\S+$/).max(2000)).min(1).max(8),
        mode: z.enum(["flatlay", "modelo"]).default("flatlay"),
        palette: z.string().max(200).optional(),
        items: z.array(ITEM).max(8).optional(),
        gaps: z.array(z.enum(["cima", "calcas", "calcado"])).max(3).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    for (const u of data.references) safeUrl(u);
    const { generateOutfitPhoto } = await import("@/server/replicate");
    const { bytes, type } = await generateOutfitPhoto(data.references, data.mode, data.palette, data.items, data.gaps);
    const ext = type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : "png";
    if (bytes.byteLength > MAX_CUTOUT) throw new Error("A imagem gerada é demasiado grande.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `conjuntos/ia-${Date.now().toString(36)}.${ext}`;
    const up = await supabaseAdmin.storage
      .from(CUTOUT_BUCKET)
      .upload(path, bytes, { contentType: type || "image/png", cacheControl: "31536000", upsert: false });
    if (up.error)
      throw new Error(
        /mime|type/i.test(up.error.message)
          ? "Falta a atualização da base de dados das imagens de conjunto (migration outfit_ai)."
          : "Não foi possível guardar a imagem gerada.",
      );
    return { url: supabaseAdmin.storage.from(CUTOUT_BUCKET).getPublicUrl(path).data.publicUrl };
  });

/**
 * Deteta onde está cada peça do conjunto na fotografia por IA (zonas clicáveis) e o que lá aparece sem
 * estar no conjunto. A fotografia tem de ser uma das nossas (armazenamento do Supabase).
 */
export const locateOutfitPieces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        photo: z.string().regex(/^https:\/\/\S+$/).max(2000),
        references: z.array(z.string().regex(/^https:\/\/\S+$/).max(2000)).min(1).max(8),
        items: z.array(ITEM).min(1).max(8),
        catalog: z.array(ITEM).max(60).default([]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (!/(^|\.)supabase\.co$/i.test(new URL(data.photo).hostname)) throw new Error("A fotografia tem de estar guardada na loja.");
    for (const u of [data.photo, ...data.references]) safeUrl(u);
    if (data.items.length !== data.references.length) throw new Error("Cada peça precisa da sua fotografia.");
    const { detectOutfitPieces } = await import("@/server/replicate");
    return { text: await detectOutfitPieces(data.photo, data.references, data.items, data.catalog) };
  });
