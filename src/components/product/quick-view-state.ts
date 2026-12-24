import { useCallback } from "react";
import { useRouter, type NavigateOptions } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { variantsQuery } from "@/lib/variants.functions";

/** Produto aberto na vista rápida (e a cor com que abre, ex.: a da peça num conjunto). */
export type QuickViewTarget = {
  slug: string;
  color?: string | undefined;
  size?: string | undefined;
  /** A cor vem do conjunto e não do cliente: só fica escolhida se houver fotografia dela. */
  suggested?: boolean | undefined;
};

// Escolha feita na vista rápida, levada para a página completa. Só em memória: ao recarregar, a página
// abre igual à que o servidor enviou.
let choice: QuickViewTarget | null = null;
export const keepChoice = (c: QuickViewTarget) => void (choice = c);
export const takeChoice = (slug: string) => (choice?.slug === slug ? choice : undefined);

declare module "@tanstack/react-router" {
  interface HistoryState {
    quickView?: QuickViewTarget;
  }
}

/**
 * A vista rápida vive no histórico do navegador, sem mudar o endereço: o botão «voltar» fecha-a e
 * devolve a página como estava, com o mesmo deslocamento.
 */
export function useQuickView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const open = useCallback(
    (target: QuickViewTarget) =>
      void router.navigate({
        to: ".",
        search: true,
        hash: true,
        state: (s: object) => ({ ...s, quickView: target }),
        resetScroll: false,
        hashScrollIntoView: false,
      } as unknown as NavigateOptions),
    [router],
  );
  /** Pede as variantes e o código da vista assim que o cliente mostra interesse. */
  const prepare = useCallback(
    (slug: string) => {
      void queryClient.prefetchQuery(variantsQuery(slug));
      void loadQuickViewShell();
      void loadQuickView();
    },
    [queryClient],
  );
  return { open, prepare };
}

export const loadQuickViewShell = () => import("./QuickView");
export const loadQuickView = () => import("./QuickViewPanel");
