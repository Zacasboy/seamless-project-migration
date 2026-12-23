import { useId, useState } from "react";
import { Check } from "lucide-react";
import { useQueries } from "@tanstack/react-query";
import type { BoardPiece } from "@/components/OutfitBoard";
import { euro, useCart } from "@/lib/cart";
import type { Product } from "@/lib/products.functions";
import { variantsQuery } from "@/lib/variants.functions";
import {
  NO_VARIANTS,
  canBuy,
  initialColor,
  keepSize,
  optionState,
  galleryPhotos,
  photoOfColor,
  purchaseState,
  type ProductVariants,
  type Selection,
} from "@/lib/variants";
import { stateHint } from "./ColorSelector";
import { ProductLink } from "./ProductLink";
import { Thumb } from "./Thumb";

const cover = (p: Product, data: ProductVariants, color: string | undefined) => {
  const photos = galleryPhotos(p, data);
  return photoOfColor(photos, color) ?? photos[0];
};

type Choice = Selection & { on: boolean };

/**
 * Comprar um conjunto peça a peça: cada uma com a sua cor e tamanho, e só as marcadas vão para o
 * carrinho. O nome abre a vista rápida; ao fechar, as escolhas continuam aqui.
 */
export function OutfitShop({
  pieces,
  products,
  currentProductId,
}: {
  pieces: BoardPiece[];
  products: Product[];
  currentProductId?: string;
}) {
  const id = useId();
  const cart = useCart();
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [error, setError] = useState("");
  const [added, setAdded] = useState(0);
  const rows = pieces.flatMap((piece) => {
    const product = products.find((p) => p.id === piece.productId);
    return product ? [{ piece, product }] : [];
  });
  const queries = useQueries({ queries: rows.map((r) => variantsQuery(r.product.slug)) });

  const items = rows.map((r, i) => {
    const data: ProductVariants = queries[i]?.data ?? NO_VARIANTS;
    const c = choices[r.piece.key];
    const start = initialColor(r.product, data, r.piece.color);
    const sel: Selection = { color: c?.color ?? start, size: c?.size };
    const state = purchaseState(r.product, data, sel);
    return { ...r, data, sel, state, on: (c?.on ?? true) && state.kind !== "sold_out" };
  });
  const chosen = items.filter((x) => x.on);
  const total = chosen.reduce((t, x) => t + Number(x.product.price), 0);

  const set = (key: string, patch: Partial<Choice>, base: Choice) => {
    setChoices((all) => ({ ...all, [key]: { ...base, ...all[key], ...patch } }));
    setError("");
    setAdded(0);
  };

  function addAll() {
    const missing = chosen.filter((x) => x.state.kind !== "ready");
    if (missing.length) {
      setError(
        `Falta escolher a cor ou o tamanho de: ${missing.map((x) => x.product.title).join(", ")}.`,
      );
      return;
    }
    for (const { product, data, sel } of chosen)
      cart.add({
        id: product.id,
        slug: product.slug,
        title: product.title,
        price: Number(product.price),
        image: cover(product, data, sel.color)?.src ?? "",
        size: sel.size,
        color: sel.color,
      });
    setAdded(chosen.length);
  }

  const field =
    "h-10 min-w-0 flex-1 rounded-md border border-border bg-card px-2 text-sm hover:border-foreground";
  return (
    <div>
      <ul className="divide-y border-y">
        {items.map(({ piece, product, data, sel, on, state }) => {
          const colors = product.color_options ?? [];
          const sizes = product.size_options ?? [];
          const base: Choice = { on, ...sel };
          const image = cover(product, data, sel.color);
          return (
            <li key={piece.key} className="flex gap-3 py-3">
              <input
                type="checkbox"
                aria-label={`Incluir ${product.title}`}
                checked={on}
                disabled={state.kind === "sold_out"}
                onChange={(e) => set(piece.key, { on: e.target.checked }, base)}
                className="mt-1 size-5 shrink-0 accent-[var(--foreground)]"
              />
              <ProductLink
                slug={product.slug}
                color={sel.color}
                tabIndex={-1}
                aria-hidden
                className="grid h-20 w-16 shrink-0 place-items-center overflow-hidden rounded-md bg-card"
              >
                <Thumb
                  src={image?.src ?? piece.image}

                  loading="lazy"
                  className="h-full w-full object-contain p-1"
                />
              </ProductLink>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <ProductLink
                    slug={product.slug}
                    color={sel.color}
                    className="min-w-0 truncate text-sm font-medium underline-offset-4 hover:underline"
                  >
                    {product.title}
                  </ProductLink>
                  <span className="num shrink-0 text-sm">{euro(Number(product.price))}</span>
                </div>
                {currentProductId === product.id && (
                  <p className="text-xs text-muted-foreground">Está a ver este artigo</p>
                )}
                {state.kind === "sold_out" ? (
                  <p className="mt-1 text-sm text-destructive">Esgotado</p>
                ) : (
                  <div className="mt-2 flex gap-2">
                    {colors.length > 0 && (
                      <select
                        aria-label={`Cor de ${product.title}`}
                        value={sel.color ?? ""}
                        onChange={(e) =>
                          set(
                            piece.key,
                            {
                              color: e.target.value,
                              size: keepSize(product, data, e.target.value, sel.size),
                            },
                            base,
                          )
                        }
                        className={field}
                      >
                        <option value="" disabled>
                          Cor
                        </option>
                        {colors.map((c) => {
                          const st = optionState(product, data, { color: c });
                          return (
                            <option key={c} value={c} disabled={!canBuy(st)}>
                              {c}
                              {stateHint(st)}
                            </option>
                          );
                        })}
                      </select>
                    )}
                    {sizes.length > 0 && (
                      <select
                        aria-label={`Tamanho de ${product.title}`}
                        value={sel.size ?? ""}
                        onChange={(e) => set(piece.key, { size: e.target.value }, base)}
                        className={field}
                      >
                        <option value="" disabled>
                          Tamanho
                        </option>
                        {sizes.map((z) => {
                          const st = optionState(product, data, { color: sel.color, size: z });
                          return (
                            <option key={z} value={z} disabled={!canBuy(st)}>
                              {z}
                              {stateHint(st, sel.color ? " nesta cor" : "")}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 flex justify-between text-sm">
        <span className="text-muted-foreground">
          {chosen.length === 1 ? "1 peça escolhida" : `${chosen.length} peças escolhidas`}
        </span>
        <span className="num">{euro(total)}</span>
      </p>
      <button
        type="button"
        onClick={addAll}
        disabled={!chosen.length}
        aria-describedby={error ? `${id}-erro` : undefined}
        className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors duration-200 hover:bg-primary/85 disabled:cursor-not-allowed disabled:bg-secondary disabled:text-muted-foreground"
      >
        {added > 0 && <Check className="size-4" aria-hidden />}
        <span aria-live="polite">
          {added > 0
            ? added === 1
              ? "Peça adicionada ao carrinho"
              : `${added} peças adicionadas ao carrinho`
            : "Adicionar as peças escolhidas"}
        </span>
      </button>
      {error && (
        <p id={`${id}-erro`} role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
