/* eslint-disable @typescript-eslint/no-explicit-any -- colunas novas de page_views fora dos tipos gerados */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { currentPath } from "@/lib/legacy-paths";
import { toSessions, type Hit } from "@/lib/traffic";

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

/** Registos de tráfego do período (só administradores conseguem ler) e nomes dos produtos. */
export function useTraffic(days: Period) {
  return useQuery({
    queryKey: ["admin", "traffic", days],
    queryFn: async () => {
      const since = new Date(Date.now() - days * 864e5).toISOString();
      const [hits, products] = await Promise.all([
        (supabase.from("page_views") as any)
          .select("session_id,event,path,product_id,channel,source,campaign,device,country,value,created_at")
          .gte("created_at", since)
          .order("created_at")
          .limit(50000)
          .then(async (r: { error: { message: string } | null }) =>
            // Base de dados ainda sem a coluna do país: lê o resto do tráfego na mesma.
            r.error && /country/i.test(r.error.message)
              ? (supabase.from("page_views") as any)
                  .select("session_id,event,path,product_id,channel,source,campaign,device,value,created_at")
                  .gte("created_at", since)
                  .order("created_at")
                  .limit(50000)
              : r,
          ),
        supabase.from("products").select("id,title,slug,image_url"),
      ]);
      if (hits.error)
        throw new Error(
          /column/i.test(hits.error.message)
            ? "Falta aplicar a atualização da base de dados do tráfego (migration traffic_events)."
            : "Não foi possível ler o tráfego.",
        );
      // Visitas anteriores à mudança de endereços contam na mesma página.
      const rows = ((hits.data ?? []) as Hit[]).map((h) => ({ ...h, path: currentPath(h.path) }));
      const names = new Map((products.data ?? []).map((p) => [p.id, p] as const));
      return { sessions: toSessions(rows), names, truncated: (hits.data ?? []).length >= 50000 };
    },
    staleTime: 60_000,
  });
}

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(["pt-PT"], { type: "region" });
  } catch {
    return null;
  }
})();

/** Nome do país em português a partir do código ISO ("??" = desconhecido). */
export function countryName(code: string) {
  if (code === "??") return "Desconhecido";
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

export const pct = (v: number) => `${(v * 100).toLocaleString("pt-PT", { maximumFractionDigits: 1 })}%`;
export const num = (v: number, d = 0) => v.toLocaleString("pt-PT", { maximumFractionDigits: d });
