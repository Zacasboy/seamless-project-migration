import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin } from "@/lib/admin-guard";
import type { Database } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseEntry } from "@/lib/photos";
import { readLimited, safeFetch, safeUrl } from "@/server/safe-fetch";

// Recortes (fotografias sem fundo) para os quadros dos conjuntos.
// O recorte é feito no navegador do administrador; aqui só se lê a fotografia original
// (os sites dos fornecedores não deixam o navegador lê-la diretamente) e se guarda o PNG final.

type StoredEntry =
  | string
  | { tipo: string; estado: string; url?: string; origem?: string; cor?: string };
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
    const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim();
    if (!res.ok || !type.startsWith("image/")) throw new Error("Não foi possível ler a fotografia.");
    const buf = Buffer.from(await readLimited(res, MAX_SOURCE, "Fotografia demasiado grande (máx. 8 MB)."));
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
              estado: z.enum(["pendente", "aprovado", "rejeitado"]),
              url: z.string().regex(/^https:\/\/\S+$/).max(2000).optional(),
              origem: z.enum(["replicate", "navegador", "comfyui", "comfyui-nova", "original"]).optional(),
              cor: z.string().trim().max(80).optional(),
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
    const { cropPng, isPng } = await import("@/server/png-crop");
    const raw = await birefnetCutout(data.photo);
    if (!isPng(raw)) throw new Error("A Replicate devolveu um formato inesperado (não PNG).");
    const { png, coverage } = cropPng(raw);
    if (png.byteLength > MAX_CUTOUT) throw new Error("Recorte demasiado grande.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const safeId = data.productId.replace(/[^a-zA-Z0-9-]/g, "");
    const path = `${safeId}/${Date.now().toString(36)}-birefnet.png`;
    const up = await supabaseAdmin.storage
      .from(CUTOUT_BUCKET)
      .upload(path, png, { contentType: "image/png", cacheControl: "31536000", upsert: false });
    if (up.error) throw new Error("Não foi possível guardar o recorte.");
    const url = supabaseAdmin.storage.from(CUTOUT_BUCKET).getPublicUrl(path).data.publicUrl;
    // Peça que ocupa quase toda a foto ou quase nada: provavelmente foto de pessoa/cenário.
    const doubtful = coverage > 0.6 || coverage < 0.02;
    return { url, doubtful };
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
