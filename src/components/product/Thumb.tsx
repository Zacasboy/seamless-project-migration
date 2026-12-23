import type { ComponentProps } from "react";

const settle = (img: HTMLImageElement | null) => {
  if (img?.complete) img.style.visibility = img.naturalWidth ? "" : "hidden";
};

/** Miniatura decorativa: se a fotografia falhar (mesmo antes de a página ficar ativa), fica o espaço limpo. */
export function Thumb(props: Omit<ComponentProps<"img">, "alt">) {
  return (
    <img
      {...props}
      alt=""
      decoding="async"
      ref={settle}
      onLoad={(e) => settle(e.currentTarget)}
      onError={(e) => settle(e.currentTarget)}
    />
  );
}
