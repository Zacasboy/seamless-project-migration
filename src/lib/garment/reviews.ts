/* eslint-disable @typescript-eslint/no-explicit-any -- garment_reviews fora dos tipos gerados */
/**
 * Revisões do administrador à representação 3D de cada produto (tabela garment_reviews).
 * O estado «verificado» só vem daqui. Sem a tabela (migração por aplicar) tudo continua a funcionar
 * com o reconhecimento automático, e o painel diz que não é possível guardar.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Fit, GarmentKind, Material } from "./classify";
import type { RepresentationStatus } from "./registry";

export const FLAGS = {
  modelo: "Modelo 3D errado",
  cor: "Cor errada",
  corte: "Corte errado",
  material: "Material errado",
  detalhes: "Faltam detalhes de construção",
  proporcoes: "Proporções erradas",
} as const;
export type Flag = keyof typeof FLAGS;

export type GarmentReview = {
  product_id: string;
  status: RepresentationStatus;
  kind: GarmentKind | null;
  fit: Fit | null;
  material: Material | null;
  flags: Flag[];
  note: string | null;
  updated_at?: string;
};

const MISSING_TABLE = /PGRST205|42P01|does not exist|schema cache/i;

/** Estado final: a decisão do administrador manda; sinalizações abertas obrigam a rever. */
export function finalStatus(
  auto: Exclude<RepresentationStatus, "verificado">,
  review: GarmentReview | null | undefined,
): RepresentationStatus {
  if (!review) return auto;
  if (review.flags.length) return "precisa_revisao";
  return review.status;
}

export function useGarmentReviews(productIds: string[]) {
  const ids = [...new Set(productIds)].sort();
  return useQuery({
    queryKey: ["garment-reviews", ids],
    enabled: ids.length > 0,
    queryFn: async (): Promise<{ reviews: Record<string, GarmentReview>; missing: boolean }> => {
      const { data, error } = await (supabase.from("garment_reviews" as any) as any)
        .select("*")
        .in("product_id", ids);
      if (error) {
        if (MISSING_TABLE.test(`${error.code} ${error.message}`))
          return { reviews: {}, missing: true };
        throw error;
      }
      const reviews: Record<string, GarmentReview> = {};
      for (const r of (data ?? []) as GarmentReview[])
        reviews[r.product_id] = { ...r, flags: (r.flags ?? []) as Flag[] };
      return { reviews, missing: false };
    },
  });
}

export function useSaveGarmentReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (r: GarmentReview) => {
      const { data: user } = await supabase.auth.getUser();
      const { error } = await (supabase.from("garment_reviews" as any) as any).upsert({
        ...r,
        updated_at: new Date().toISOString(),
        updated_by: user.user?.id ?? null,
      });
      if (error) {
        if (MISSING_TABLE.test(`${error.code} ${error.message}`))
          throw new Error(
            "A tabela garment_reviews ainda não existe: falta aplicar a migração 20261215030000_garment_reviews.",
          );
        throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["garment-reviews"] }),
  });
}
