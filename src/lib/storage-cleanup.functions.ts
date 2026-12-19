import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin } from "@/lib/admin-guard";
import { CUTOUT_BUCKET } from "@/lib/cutouts.functions";

// Limpeza de imagens sem uso (recortes e fotografias de conjuntos que nenhuma tabela usa).
// A lista é sempre calculada aqui no servidor, na base de dados; o navegador não escolhe
// o que se apaga. Ficheiros com menos de 24 h ficam (podem estar num conjunto por guardar).

const MIN_AGE = "24 hours";
const BATCH = 100;

export type UnusedSummary = {
  count: number;
  bytes: number;
  oldest: string | null;
  newest: string | null;
};

async function findUnused() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("unused_storage_objects", {
    p_bucket: CUTOUT_BUCKET,
    p_min_age: MIN_AGE,
  });
  if (error)
    throw new Error(
      /function|does not exist/i.test(error.message)
        ? "Falta a atualização da base de dados 20261218220000_unused_storage_objects.sql."
        : "Não foi possível procurar as imagens sem uso.",
    );
  return { supabaseAdmin, files: data ?? [] };
}

function summary(files: { size: number; created_at: string }[]): UnusedSummary {
  return {
    count: files.length,
    bytes: files.reduce((s, f) => s + (Number(f.size) || 0), 0),
    oldest: files[0]?.created_at ?? null,
    newest: files.at(-1)?.created_at ?? null,
  };
}

export const getUnusedImages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { files } = await findUnused();
    return summary(files);
  });

export const removeUnusedImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin, files } = await findUnused();
    let removed = 0;
    let bytes = 0;
    for (let i = 0; i < files.length; i += BATCH) {
      const batch = files.slice(i, i + BATCH);
      const { data, error } = await supabaseAdmin.storage
        .from(CUTOUT_BUCKET)
        .remove(batch.map((f) => f.name));
      if (error)
        throw new Error(`Apagadas ${removed} imagens; as restantes falharam. Tente de novo.`);
      const gone = new Set((data ?? []).map((o) => o.name));
      for (const f of batch)
        if (gone.has(f.name)) {
          removed++;
          bytes += Number(f.size) || 0;
        }
    }
    return { removed, bytes };
  });
