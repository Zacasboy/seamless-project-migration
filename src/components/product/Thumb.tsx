import type { ComponentProps } from "react";
import { photoUrl, showOriginal } from "@/lib/images";

const settle = (img: HTMLImageElement | null) => {
  if (img?.complete) img.style.visibility = img.naturalWidth ? "" : "hidden";
};

/**
 * Miniatura decorativa, num tamanho pequeno. Se a versão reduzida falhar, tenta a original; se esta
 * também falhar (mesmo antes de a página ficar ativa), fica o espaço limpo.
 */
export function Thumb({
  src,
  ...props
}: Omit<ComponentProps<"img">, "alt" | "src"> & { src: string }) {
  const failed = (img: HTMLImageElement) => {
    if (!showOriginal(img, src)) settle(img);
  };
  return (
    <img
      {...props}
      src={photoUrl(src, 220)}
      alt=""
      decoding="async"
      ref={(img) => {
        if (img?.complete && img.currentSrc && !img.naturalWidth) failed(img);
        else settle(img);
      }}
      onLoad={(e) => settle(e.currentTarget)}
      onError={(e) => failed(e.currentTarget)}
    />
  );
}
