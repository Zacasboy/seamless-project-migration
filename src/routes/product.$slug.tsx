import { createFileRoute, Link, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { StoreLayout } from "@/components/StoreLayout";
import { ProductCard } from "@/components/ProductCard";
import { Button } from "@/components/ui/button";
import { getProduct, productsQuery, STORE_STALE_MS, type Product } from "@/lib/products.functions";
import { euro } from "@/lib/cart";
import { storePhotos } from "@/lib/photos";
import { renamedProduct } from "@/lib/renamed-products";
import { seo } from "@/lib/site";
import { trackView } from "@/lib/track";
import { OutfitBoard } from "@/components/OutfitBoard";
import { outfitsQuery, type OutfitRow, approvedOutfitPhoto } from "@/lib/outfits.functions";
import { boardPieces } from "@/lib/outfits";
import { variantsQuery } from "@/lib/variants.functions";
import { useProductSelection } from "@/hooks/use-product-selection";
import { OutfitShop } from "@/components/product/OutfitShop";
import { ProductDetails } from "@/components/product/ProductDetails";
import { ProductGallery } from "@/components/product/ProductGallery";
import { ProductOptions, photoNote } from "@/components/product/ProductOptions";
import { takeChoice } from "@/components/product/quick-view-state";
import { PurchaseButton } from "@/components/product/PurchaseButton";

const productQuery = (slug: string) =>
  queryOptions({
    queryKey: ["product", slug],
    queryFn: () => getProduct({ data: { slug } }),
    staleTime: STORE_STALE_MS,
  });

export const Route = createFileRoute("/product/$slug")({
  loader: async ({ context, params }) => {
    const qc = context.queryClient;
    // Vindo de outra página da loja, o artigo já está no catálogo em memória (mesmas colunas).
    const list = qc.getQueryState(productsQuery.queryKey);
    const known = list?.data?.find((x) => x.slug === params.slug);
    if (known && !qc.getQueryData(productQuery(params.slug).queryKey))
      qc.setQueryData(productQuery(params.slug).queryKey, known, { updatedAt: list!.dataUpdatedAt });
    const [p] = await Promise.all([
      qc.ensureQueryData(productQuery(params.slug)),
      qc.ensureQueryData(productsQuery),
      // Conjuntos são um extra: se falharem, a página do produto abre na mesma.
      qc.ensureQueryData(outfitsQuery),
      qc.ensureQueryData(variantsQuery(params.slug)),
    ]);
    if (!p) {
      const slug = renamedProduct(params.slug);
      if (slug)
        throw redirect({ to: "/product/$slug", params: { slug }, search: true, statusCode: 301 });
      throw notFound();
    }
    const photos = storePhotos(p);
    return {
      // O meta title já traz a marca ("… | Pallessiani") e seo() volta a juntá-la.
      title: (p.meta_title || p.title).replace(/\s*[|—–-]\s*Pallessiani\s*$/i, "") || p.title,
      description: (p.meta_description || p.description || p.title).slice(0, 160),
      slug: p.slug,
      // Um recorte sem fundo fica mal numa partilha: primeiro, uma fotografia com fundo.
      image: (photos.find((x) => !x.cutout) ?? photos[0])?.src,
    };
  },
  head: ({ loaderData }) => {
    if (!loaderData)
      return seo({
        title: "Artigo indisponível",
        description: "Artigo indisponível.",
        noindex: true,
      });
    const s = seo({
      title: loaderData.title,
      description: loaderData.description,
      path: `/product/${loaderData.slug}`,
      image: loaderData.image,
    });
    return { ...s, meta: [...s.meta, { property: "og:type", content: "product" }] };
  },
  notFoundComponent: () => (
    <StoreLayout>
      <div className="mx-auto max-w-xl px-6 py-32 text-center">
        <p className="eyebrow">Erro 404</p>
        <h1 className="mt-3 text-4xl">Este artigo já não está disponível</h1>
        <p className="mt-3 text-muted-foreground">Pode ter esgotado ou mudado de nome.</p>
        <Button asChild className="mt-8">
          <Link to="/shop">Ver a loja</Link>
        </Button>
      </div>
    </StoreLayout>
  ),
  component: ProductPage,
});

function ProductPage() {
  const { slug } = Route.useParams();
  const { data: p } = useSuspenseQuery(productQuery(slug));
  const { data: all } = useSuspenseQuery(productsQuery);
  const { data: outfits } = useSuspenseQuery(outfitsQuery);
  useEffect(() => {
    if (p) trackView(`/product/${slug}`, p.id);
  }, [slug, p]);
  if (!p) return null;
  const related = all.filter((x) => x.id !== p.id && x.category !== p.category).slice(0, 4);

  return (
    <StoreLayout className="pb-sticky md:pb-0">
      <nav
        aria-label="Caminho"
        className="num mx-auto max-w-[1440px] px-4 pt-6 text-xs text-muted-foreground md:px-10"
      >
        <Link to="/shop" className="hover:underline">
          Loja
        </Link>
        <span aria-hidden> / </span>
        <Link to="/shop" search={{ categoria: p.category }} className="hover:underline">
          {p.category}
        </Link>
        {p.garment_type && (
          <>
            <span aria-hidden> / </span>
            <Link to="/shop" search={{ categoria: p.category, tipo: p.garment_type }} className="hover:underline">
              {p.garment_type}
            </Link>
          </>
        )}
      </nav>
      <ProductMain key={p.id} product={p} />

      <ShopTheLook productId={p.id} outfits={outfits} products={all} />

      {related.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 pb-16 pt-12 md:px-10">
          <h2 className="mb-6 border-b border-foreground pb-3 text-2xl md:text-3xl">
            Completa o look
          </h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6">
            {related.map((r) => (
              <ProductCard key={r.id} p={r} />
            ))}
          </div>
        </section>
      )}
    </StoreLayout>
  );
}

/** Fotografias, escolha de cor e tamanho, compra e ficha do artigo. */
function ProductMain({ product: p }: { product: Product }) {
  const s = useProductSelection(p, takeChoice(p.slug));
  const nav = useNavigate();

  return (
    <div data-product-panel>
      <div className="mx-auto grid max-w-[1440px] gap-6 py-6 md:px-10 md:py-8 lg:grid-cols-12 lg:gap-12">
        <ProductGallery
          photos={s.photos}
          index={s.photoIndex}
          onIndex={s.showPhoto}
          alt={p.image_alt?.trim() || p.title}
          eager
          swap={s.swap}
          note={photoNote(s)}
          className="lg:sticky lg:top-32 lg:col-span-7 lg:self-start"
          stageClassName="aspect-[4/5] max-h-[72vh] w-full bg-card"
        />
        <div className="h-fit px-4 md:px-0 lg:col-span-5">
          {p.garment_type && (
            <Link
              to="/shop"
              search={{ categoria: p.category, tipo: p.garment_type }}
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              {p.garment_type}
            </Link>
          )}
          <h1 className="mt-1 text-3xl !font-semibold md:text-4xl">{p.title}</h1>
          <p className="num mt-3 text-2xl">{euro(Number(p.price))}</p>
          <p className="mb-6 text-xs text-muted-foreground">IVA incluído</p>
          <ProductOptions s={s} />
          <PurchaseButton s={s} className="mt-8 hidden md:inline-flex" />
          {s.status === "added" && (
            <Link to="/cart" className="mt-3 hidden h-11 items-center text-sm underline underline-offset-4 md:inline-flex">
              Ver carrinho
            </Link>
          )}
          <ProductDetails product={p} />
        </div>
      </div>

      {/* Barra de compra fixa em telemóvel */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur md:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">{p.title}</p>
            <p className="num text-lg">{euro(Number(p.price))}</p>
          </div>
          {s.status === "added" ? (
            <Button size="lg" className="rounded-full" onClick={() => void nav({ to: "/cart" })}>
              Ver carrinho
            </Button>
          ) : (
            <PurchaseButton s={s} className="w-auto px-5 text-sm" />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * "Shop the look": os conjuntos em que este artigo entra, com um ponto sobre cada peça.
 * Passar o rato (ou o 1.º toque) destaca a peça; clicar abre-a na vista rápida.
 */
function ShopTheLook({
  productId,
  outfits,
  products,
}: {
  productId: string;
  outfits: OutfitRow[];
  products: Product[];
}) {
  const looks = outfits.filter((o) => o.items.some((i) => i.product_id === productId)).slice(0, 2);
  if (!looks.length) return null;
  return (
    <section className="mx-auto max-w-[1440px] px-4 pt-14 md:px-10" aria-labelledby="stl">
      <h2 id="stl" className="mb-6 border-b border-foreground pb-3 text-2xl md:text-3xl">
        Shop the look
      </h2>
      <div className="space-y-12">
        {looks.map((o) => {
          const pieces = boardPieces(o.items, products);
          return (
            <div key={o.id} className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] md:gap-10">
              <OutfitBoard title={o.title} background={o.background} pieces={pieces} hotspots currentProductId={productId} photo={approvedOutfitPhoto(o)} />
              <div className="md:self-center">
                <p className="text-xl">{o.title}</p>
                {o.description && <p className="mt-1 text-sm text-muted-foreground">{o.description}</p>}
                <div className="mt-5">
                  <OutfitShop pieces={pieces} products={products} currentProductId={productId} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
