import { queryOptions } from "@tanstack/react-query";

/**
 * Pergunta ao Supabase se a entrada com Google está ativa no projeto. Se estiver desligada (ou se
 * não houver resposta), o botão não aparece, para o cliente não cair numa página de erro.
 */
export async function googleEnabled(): Promise<boolean> {
  const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
  if (!url || !key) return false;
  const res = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/settings`, {
    headers: { apikey: key },
  });
  if (!res.ok) throw new Error(`Definições de entrada indisponíveis (${res.status})`);
  const body = (await res.json()) as { external?: Record<string, boolean> };
  return body.external?.["google"] === true;
}

export const googleEnabledQuery = queryOptions({
  queryKey: ["auth-google-enabled"],
  queryFn: googleEnabled,
  staleTime: 5 * 60_000,
});
