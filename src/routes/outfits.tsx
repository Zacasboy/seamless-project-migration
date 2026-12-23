import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { StoreLayout } from "@/components/StoreLayout";
import { OutfitBoard } from "@/components/OutfitBoard";
import { OutfitShop } from "@/components/product/OutfitShop";
import { outfitsQuery, approvedOutfitPhoto } from "@/lib/outfits.functions";
import { boardPieces } from "@/lib/outfits";
import { seo } from "@/lib/site";
import { productsQuery } from "@/lib/products.functions";

export const Route = createFileRoute("/outfits")({
  head: () =>
    seo({
      title: "Conjuntos",
      description: "Conjuntos Pallessiani escolhidos peça a peça, prontos a vestir. Passe o rato por cada peça para a ver.",
      path: "/outfits",
    }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(outfitsQuery),
      context.queryClient.ensureQueryData(productsQuery),
    ]);
  },
  component: Outfits,
});

function Outfits() {
  const { data: outfits } = useSuspenseQuery(outfitsQuery);
  const { data: products } = useSuspenseQuery(productsQuery);
  return (
    <StoreLayout>
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-10">
        <h1 className="text-3xl md:text-4xl">Conjuntos</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          Peças do nosso catálogo, escolhidas para usar juntas. Escolha a cor e o tamanho de cada
          uma e leve só as que quiser; clique numa peça para a ver de perto.
        </p>
        {outfits.length === 0 ? (
          <p className="py-20 text-center text-muted-foreground">Os primeiros conjuntos estão a ser preparados.</p>
        ) : (
          <div className="mt-8 grid gap-x-6 gap-y-14 md:grid-cols-2 xl:grid-cols-3">
            {outfits.map((o, i) => {
              const pieces = boardPieces(o.items, products);
              if (pieces.length < 2) return null;
              return (
                <article key={o.id} id={o.slug} className="min-w-0 scroll-mt-28">
                  <OutfitBoard title={o.title} background={o.background} pieces={pieces} eager={i < 2} photo={approvedOutfitPhoto(o)} hotspots={!!approvedOutfitPhoto(o)} />
                  <div className="mt-3 flex items-baseline justify-between gap-4">
                    <h2 className="text-lg">{o.title}</h2>
                  </div>
                  {o.description && <p className="mt-1 text-sm text-muted-foreground">{o.description}</p>}
                  <div className="mt-3">
                    <OutfitShop pieces={pieces} products={products} />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </StoreLayout>
  );
}
