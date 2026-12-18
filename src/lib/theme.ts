import { createServerFn } from "@tanstack/react-start";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { publicClient } from "@/lib/products.functions";

// Temas visuais da loja. O painel escolhe um; a loja aplica-o a todos os visitantes.
export const STORE_THEMES = [
  {
    id: "ficha",
    name: "Ficha técnica",
    description: "Cinza quente e grafite, grelha rigorosa e especificações em monoespaçada.",
    swatches: ["#F2F2F0", "#FFFFFF", "#161616", "#5B1F24"],
    sample: "IBM Plex Sans",
  },
  {
    id: "pedra",
    name: "Pedra",
    description: "Boutique suave: pedra clara, serifada leve e acento pau-rosa.",
    swatches: ["#F6F4F0", "#ECE8E2", "#23201C", "#8A4B3E"],
    sample: "EB Garamond",
  },
  {
    id: "pedra-ficha",
    name: "Pedra técnica",
    description: "As cores da Pedra com a estrutura e as especificações da Ficha técnica.",
    swatches: ["#F6F4F0", "#FFFFFF", "#23201C", "#8A4B3E"],
    sample: "EB Garamond + IBM Plex",
  },
  {
    id: "editorial",
    name: "Editorial",
    description:
      "Papel branco e tinta preta: fotografia de campanha a toda a largura, títulos condensados e uma interface que quase desaparece.",
    swatches: ["#FFFFFF", "#F0EFE7", "#000000", "#2F3440"],
    sample: "Inter + Barlow Condensed",
  },
] as const;

export type StoreThemeId = (typeof STORE_THEMES)[number]["id"];
export const DEFAULT_THEME: StoreThemeId = "ficha";

export function normalizeTheme(v: unknown): StoreThemeId {
  return STORE_THEMES.some((t) => t.id === v) ? (v as StoreThemeId) : DEFAULT_THEME;
}

// Lê o tema guardado. Sem a tabela store_settings (migration por aplicar) usa o predefinido.
export const getStoreTheme = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const { data, error } = await publicClient()
      .from("store_settings")
      .select("value")
      .eq("key", "theme")
      .maybeSingle();
    if (error) return DEFAULT_THEME;
    return normalizeTheme(data?.value);
  } catch {
    return DEFAULT_THEME;
  }
});

export const storeThemeQuery = queryOptions({
  queryKey: ["store-theme"],
  queryFn: () => getStoreTheme(),
  staleTime: 60_000,
});

// Tema em uso nesta página. "?tema=<id>" mostra outro tema só a quem abre a ligação, para o
// pré-visualizar antes de o aplicar a todos no painel.
export function useStoreTheme(): StoreThemeId {
  const { data } = useQuery(storeThemeQuery);
  const search = useRouterState({ select: (s) => s.location.search }) as Record<string, unknown>;
  const preview = search["tema"];
  if (STORE_THEMES.some((t) => t.id === preview)) return preview as StoreThemeId;
  return data ?? DEFAULT_THEME;
}
