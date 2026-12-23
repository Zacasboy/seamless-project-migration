import type { ProductSelection } from "@/hooks/use-product-selection";
import { SizeGuide } from "@/components/SizeGuide";
import { AttributeSelector } from "./AttributeSelector";
import { ColorSelector, stateHint } from "./ColorSelector";

/** Cor e tamanho, com o estado do stock da combinação escolhida. */
export function ProductOptions({ s }: { s: ProductSelection }) {
  const { product: p, purchase } = s;
  const low = purchase.kind === "ready" && purchase.low;
  const stock =
    purchase.kind === "sold_out"
      ? "Esgotado"
      : low
        ? "Últimas unidades"
        : p.stock_status === "in_stock" || p.stock_status === "low_stock"
          ? "Em stock"
          : "";
  return (
    <div className="space-y-6">
      {stock && (
        <p
          role="status"
          className={`text-sm ${purchase.kind === "sold_out" ? "text-destructive" : low ? "text-warning" : "text-success"}`}
        >
          {stock}
        </p>
      )}
      <ColorSelector s={s} />
      <AttributeSelector
        name="size"
        label="Tamanho"
        placeholder="escolha o tamanho"
        options={p.size_options ?? []}
        value={s.size}
        stateOf={s.sizeState}
        onPick={s.pickSize}
        missingIn={s.color ? ` em ${s.color}` : ""}
        error={s.error?.on === "size" ? s.error.text : undefined}
        notice={s.notice}
        aside={<SizeGuide product={p} selected={s.size} />}
      />
      {s.error?.on === "buy" && (
        <p role="alert" className="text-sm text-destructive">
          {s.error.text}
        </p>
      )}
    </div>
  );
}

/** Aviso honesto quando a fotografia que se vê pode não ser da cor escolhida. */
export function photoNote(s: ProductSelection) {
  const shown = s.photos[s.photoIndex]?.color;
  if ((s.product.color_options?.length ?? 0) < 2 || !s.photos.length || shown === s.color) return;
  if (shown) return `Esta fotografia mostra a cor ${shown}${stateHint(s.colorState(shown))}.`;
  if (!s.color) return;
  return s.colorPhoto
    ? "Fotografia geral do artigo: pode mostrar outra cor."
    : `Sem fotografia em ${s.color}. As imagens podem mostrar outra cor.`;
}
