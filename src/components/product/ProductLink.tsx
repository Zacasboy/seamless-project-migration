import type { ComponentProps, MouseEvent } from "react";
import { Link } from "@tanstack/react-router";
import { rememberOpening } from "./opening";
import { useQuickView } from "./quick-view-state";

/** Clique simples, sem teclas: tudo o resto (novo separador, copiar ligação) fica com o navegador. */
export const isPlainClick = (e: MouseEvent) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !e.defaultPrevented;

type Props = Omit<ComponentProps<"a">, "href" | "onClick"> & {
  slug: string;
  color?: string | null | undefined;
};

/**
 * Ligação para um produto que abre a vista rápida. O endereço continua a ser o da página do produto,
 * para motores de busca, novos separadores e navegadores sem JavaScript.
 */
export function ProductLink({ slug, color, children, ...rest }: Props) {
  const { open, prepare } = useQuickView();
  const soon = () => prepare(slug);
  return (
    <Link
      {...(rest as object)}
      to="/product/$slug"
      params={{ slug }}
      onMouseEnter={soon}
      onFocus={soon}
      onTouchStart={soon}
      onClick={(e: MouseEvent) => {
        if (!isPlainClick(e)) return;
        e.preventDefault();
        rememberOpening(e.currentTarget as HTMLElement);
        open({ slug, ...(color ? { color } : {}) });
      }}
    >
      {children}
    </Link>
  );
}
