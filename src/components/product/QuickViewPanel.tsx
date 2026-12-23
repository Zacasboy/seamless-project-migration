import { useEffect } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useProductSelection } from "@/hooks/use-product-selection";
import { euro } from "@/lib/cart";
import { productsQuery, type Product } from "@/lib/products.functions";
import { SITE } from "@/lib/site";
import { trackView } from "@/lib/track";
import { ProductGallery } from "./ProductGallery";
import { ProductOptions, photoNote } from "./ProductOptions";
import { PurchaseButton } from "./PurchaseButton";
import { keepChoice, type QuickViewTarget } from "./quick-view-state";

export function QuickViewPanel({ target }: { target: QuickViewTarget }) {
  const { data: products, isPending } = useQuery(productsQuery);
  const product = products?.find((p) => p.slug === target.slug);
  if (!product)
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <DialogPrimitive.Title className="text-2xl">
          {isPending ? "A abrir o artigo…" : "Este artigo já não está disponível"}
        </DialogPrimitive.Title>
      </div>
    );
  return <Content product={product} target={target} />;
}

function Content({ product: p, target }: { product: Product; target: QuickViewTarget }) {
  const s = useProductSelection(p, target);
  // Conta como visita ao artigo, tal como a página do produto.
  useEffect(() => trackView(`/product/${p.slug}`, p.id), [p.slug, p.id]);
  const alt = p.image_alt?.trim() || p.title;

  return (
    <div className="lg:grid lg:h-full lg:grid-cols-[minmax(0,1.75fr)_minmax(22rem,1fr)]">
      <ProductGallery
        photos={s.photos}
        index={s.photoIndex}
        onIndex={s.showPhoto}
        alt={alt}
        eager
        globalKeys
        opens
        swap={s.swap}
        note={photoNote(s)}
        className="lg:h-full lg:px-10 lg:pb-8"
        stageClassName="h-[56svh] lg:h-auto lg:min-h-0 lg:flex-1"
      />
      <div className="flex flex-col px-5 pb-4 pt-6 md:px-10 lg:overflow-y-auto lg:pb-10 lg:pl-4 lg:pr-12 lg:pt-20">
        <div className="cascade mx-auto w-full max-w-md lg:my-auto">
          <p className="spec">{SITE.name}</p>
          <DialogPrimitive.Title className="mt-2 text-[clamp(1.75rem,2.6vw,2.6rem)] !font-semibold leading-[1.05]">
            {p.title}
          </DialogPrimitive.Title>
          <p className="num mt-3 text-xl">{euro(Number(p.price))}</p>
          <p className="mb-6 text-xs text-muted-foreground">IVA incluído</p>
          <ProductOptions s={s} />
          {/* Em telemóvel, a compra fica sempre à mão no fundo do ecrã. */}
          <div className="sticky bottom-0 z-10 -mx-5 mt-6 bg-card px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 md:-mx-10 md:px-10 lg:static lg:mx-0 lg:p-0">
            <PurchaseButton s={s} />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
            <Link
              to="/product/$slug"
              params={{ slug: p.slug }}
              onClick={() => keepChoice({ slug: p.slug, color: s.color, size: s.size })}
              className="group inline-flex h-11 items-center gap-2 underline underline-offset-4"
            >
              Ver detalhes completos
              <ArrowRight
                className="size-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden
              />
            </Link>
            {s.status === "added" && (
              <Link
                to="/cart"
                className="inline-flex h-11 items-center underline underline-offset-4"
              >
                Ver carrinho
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
