import type { ComponentProps } from "react";
import { photoSet, photoUrl, showOriginal } from "@/lib/images";

type Props = Omit<ComponentProps<"img">, "src" | "srcSet" | "ref" | "onError"> & {
  src: string;
  /** Largura que a fotografia ocupa no ecrã; é por ela que o navegador escolhe o tamanho. */
  sizes: string;
};

/** Fotografia no tamanho certo para o ecrã. Se a versão reduzida falhar, mostra a original. */
export function Photo({ src, sizes, alt, ...rest }: Props) {
  const set = photoSet(src);
  return (
    <img
      decoding="async"
      {...rest}
      alt={alt}
      sizes={set ? sizes : undefined}
      srcSet={set}
      src={photoUrl(src, 640)}
      // O ref apanha a que falhou antes de a página ficar ativa.
      ref={(img) => {
        if (img?.complete && img.currentSrc && !img.naturalWidth) showOriginal(img, src);
      }}
      onError={(e) => showOriginal(e.currentTarget, src)}
    />
  );
}
