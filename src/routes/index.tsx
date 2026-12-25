import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { StoreLayout } from "@/components/StoreLayout";
import { ProductCard } from "@/components/ProductCard";
import { productsQuery, type Product } from "@/lib/products.functions";
import { Photo } from "@/components/Photo";
import { ProductImage } from "@/components/ProductImage";
import { seo } from "@/lib/site";
import { euro } from "@/lib/cart";
import { DELIVERY_MAX_DAYS } from "@/lib/shipping";
import { useStoreTheme } from "@/lib/theme";
import { storePhotos } from "@/lib/photos";
import { ArrowRight } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () =>
    seo({
      title: "Calçado, roupa e acessórios intemporais",
      description:
        "Calçado, malhas, casacos, calças, malas e acessórios de estilo intemporal. Entrega em Portugal e nos Estados Unidos.",
      path: "/",
    }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(productsQuery),
      // Sem conjuntos (ou erro a lê-los), a página inicial mostra a secção antiga.
      context.queryClient
        .ensureQueryData(outfitsQuery)
        .catch(() => context.queryClient.setQueryData(outfitsQuery.queryKey, [])),
    ]);
  },
  component: Home,
});

import { CATEGORIES } from "@/lib/taxonomy";
import { OutfitBoard } from "@/components/OutfitBoard";
import { boardPieces } from "@/lib/outfits";
import { outfitsQuery, approvedOutfitPhoto } from "@/lib/outfits.functions";

const SERVICE: [string, string][] = [
  ["Entrega", `Portugal e EUA, até ${DELIVERY_MAX_DAYS} dias`],
  ["Devolução", "14 dias após a receção"],
  ["Pagamento", "Indicado antes de concluir a encomenda"],
];

function Home() {
  const { data } = useSuspenseQuery(productsQuery);
  const byCat = (c: string) => data.filter((p) => p.category === c);
  const latest = [...data]
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))
    .slice(0, 8);
  const looks = byCat("Coordenados");
  const { data: outfits } = useSuspenseQuery(outfitsQuery);
  const boards = outfits
    .map((o) => ({ ...o, pieces: boardPieces(o.items, data) }))
    .filter((o) => o.pieces.length >= 2)
    .slice(0, 3);
  // Categorias com artigos (as reais primeiro), até seis mosaicos.
  const CATS = CATEGORIES.map((c) => ({ cat: c.name, line: c.line }))
    .filter(({ cat }) => byCat(cat).length > 0)
    .sort((a, b) => Number(a.cat === "Coordenados") - Number(b.cat === "Coordenados"))
    .slice(0, 6);
  const theme = useStoreTheme();
  return (
    <StoreLayout>
      {theme === "editorial" ? (
        <EditorialHero products={latest.length ? latest : data} />
      ) : (
        <Banner />
      )}

      <section className="mx-auto max-w-[1440px] px-4 pt-14 md:px-10 md:pt-20">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-foreground pb-3">
          <h2 className="section-title text-2xl md:text-3xl">Comprar por categoria</h2>
          <p className="num text-xs text-muted-foreground">{data.length} artigos em catálogo</p>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-6">
          {CATS.map(({ cat, line }, k) => {
            const items = byCat(cat);
            const lead = items[0];
            const from = items.length ? Math.min(...items.map((p) => Number(p.price))) : 0;
            return (
              <Link
                key={cat}
                to="/shop"
                search={{ categoria: cat }}
                className="product-card group flex flex-col !text-left"
              >
                <div className="aspect-[4/5] overflow-hidden md:aspect-[3/4]">
                  {lead ? (
                    <ProductImage
                      product={lead}
                      loading={k < 2 ? "eager" : "lazy"}
                      alt={`${cat}: ${lead.title}`}
                      sizes="(min-width: 768px) 33vw, 50vw"
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="plate h-full w-full" />
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1 p-3 md:p-5">
                  <h3 className="text-xl group-hover:underline group-hover:underline-offset-4 md:text-2xl">
                    {cat}
                  </h3>
                  <p className="num text-xs text-muted-foreground">
                    {items.length} {items.length === 1 ? "artigo" : "artigos"}
                  </p>
                  <p className="spec">{line}</p>
                  {items.length > 0 && (
                    <p className="num mt-auto pt-1 text-xs">desde {euro(from)}</p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <Section title="Novidades" items={latest} link={{}} />
      {boards.length > 0 ? (
        <section className="mx-auto max-w-[1440px] px-4 pt-14 md:px-10 md:pt-20">
          <div className="flex items-baseline justify-between gap-4 border-b border-foreground pb-3">
            <h2 className="section-title text-2xl md:text-3xl">Conjuntos completos</h2>
            <Link to="/outfits" className="text-sm underline-offset-4 hover:underline">
              Ver todos
            </Link>
          </div>
          <div
            className={`mt-6 grid gap-6 ${boards.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3"}`}
          >
            {boards.map((b) => (
              <div key={b.id}>
                <OutfitBoard
                  title={b.title}
                  background={b.background}
                  pieces={b.pieces}
                  photo={approvedOutfitPhoto(b)}
                  hotspots={!!approvedOutfitPhoto(b)}
                />
                <Link to="/outfits" hash={b.slug} className="mt-3 block text-lg hover:underline">
                  {b.title}
                </Link>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <Section title="Coordenados" items={looks} link={{ categoria: "Coordenados" }} />
      )}

      <section className="mx-auto max-w-[1440px] px-4 pt-20 md:px-10">
        <dl className="grid border-y border-foreground md:grid-cols-3">
          {SERVICE.map(([k, v]) => (
            <div
              key={k}
              className="border-b py-5 last:border-b-0 md:border-b-0 md:border-r md:px-6 md:first:pl-0 md:last:border-r-0"
            >
              <dt className="spec">{k}</dt>
              <dd className="mt-1 text-sm">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </StoreLayout>
  );
}

// Banner de campanha entre o cabeçalho e os produtos.
// A fotografia vem de VITE_CAMPAIGN_IMAGE_URL (https); sem ela mostra a superfície do tema.
const CAMPAIGN_IMAGE = (import.meta.env["VITE_CAMPAIGN_IMAGE_URL"] as string | undefined)?.trim();

function Banner() {
  const img = CAMPAIGN_IMAGE?.startsWith("https://") ? CAMPAIGN_IMAGE : "";
  return (
    <section aria-labelledby="banner-titulo" className="border-b">
      <div className="mx-auto grid max-w-[1440px] md:grid-cols-12">
        <div className="flex flex-col justify-between gap-10 bg-foreground px-6 py-10 text-background md:col-span-5 md:px-10 md:py-14">
          <p className="num text-xs uppercase tracking-wide opacity-70">Coleção outono 2026</p>
          <div>
            <h1
              id="banner-titulo"
              className="max-w-[16ch] text-[clamp(2.4rem,4.6vw,4rem)] leading-[1.02]"
            >
              Calçado, malhas e acessórios para durar.
            </h1>
            <p className="mt-5 max-w-[42ch] leading-relaxed opacity-80">
              Pele, camurça e malha escolhidas para os meses frios, com entrega em Portugal e nos
              EUA.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/shop"
              className="inline-flex h-12 items-center bg-background px-7 text-[0.9375rem] tracking-[0.02em] text-foreground hover:bg-background/90"
            >
              Ver a coleção
            </Link>
            <Link
              to="/shop"
              search={{ categoria: "Calçado" }}
              className="inline-flex h-12 items-center border border-background/60 px-7 text-[0.9375rem] tracking-[0.02em] hover:bg-background/10"
            >
              Ver calçado
            </Link>
          </div>
        </div>
        {/* Sem fotografia de campanha, no telemóvel os produtos sobem para o lugar dela. */}
        <div
          className={`relative min-h-[280px] md:col-span-7 md:min-h-[520px] ${img ? "" : "hidden md:block"}`}
        >
          {img ? (
            <img
              src={img}
              alt="Campanha Pallessiani outono 2026"
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="plate absolute inset-0 flex items-end p-5">
              <span className="num text-[11px] uppercase tracking-wide">
                Fotografia de campanha em breve
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// Campanha do tema editorial: fotografia a toda a largura, título condensado em baixo à esquerda.
// Sem VITE_CAMPAIGN_IMAGE_URL, usa duas fotografias (com fundo) dos artigos mais recentes lado a lado.
function EditorialHero({ products }: { products: Product[] }) {
  const img = CAMPAIGN_IMAGE?.startsWith("https://") ? CAMPAIGN_IMAGE : "";
  const pairs = img
    ? []
    : products
        .map((p) => ({ p, photo: storePhotos(p).find((x) => !x.cutout) ?? storePhotos(p)[0] }))
        .filter((x) => x.photo)
        .slice(0, 2);
  return (
    <section
      aria-labelledby="banner-titulo"
      className="relative isolate overflow-hidden bg-[#2f3440] text-white"
    >
      <div className="relative min-h-[min(78svh,640px)] md:min-h-[min(82vh,760px)]">
        {img ? (
          <img
            src={img}
            alt="Campanha Pallessiani outono 2026"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className={`absolute inset-0 grid ${pairs.length > 1 ? "grid-cols-2" : ""} gap-px`}>
            {pairs.map(({ p, photo }, k) => (
              <div
                key={p.id}
                className={`relative overflow-hidden ${photo!.cutout ? "bg-[#f0efe7]" : ""} ${k === 1 ? "hidden sm:block" : ""} ${pairs.length > 1 && k === 0 ? "col-span-2 sm:col-span-1" : ""}`}
              >
                <Photo
                  src={photo!.src}
                  alt=""
                  sizes="(min-width: 640px) 50vw, 100vw"
                  fetchPriority={k === 0 ? "high" : "auto"}
                  className={`absolute inset-0 h-full w-full ${photo!.cutout ? "object-contain p-[12%]" : "object-cover"}`}
                />
              </div>
            ))}
          </div>
        )}
        {/* Escurece só a parte de baixo, onde fica o texto. */}
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/60 via-black/20 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-[1440px] px-5 pb-10 md:px-10 md:pb-14">
          <p className="text-[11px] uppercase tracking-[0.14em] opacity-85">Coleção outono 2026</p>
          <h1
            id="banner-titulo"
            className="campaign-title mt-3 max-w-[12ch] text-[clamp(3.25rem,9vw,7rem)] text-white"
          >
            Feito para durar
          </h1>
          <p className="mt-4 max-w-[44ch] text-[15px] leading-relaxed opacity-90 md:text-lg">
            Calçado, malhas e acessórios em pele, camurça e malha, com entrega em Portugal e nos
            EUA.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-4">
            <Link
              to="/shop"
              className="inline-flex h-11 items-center rounded-[4px] border border-white bg-white px-6 text-xs font-medium uppercase tracking-[0.08em] text-black hover:bg-white/90"
            >
              Ver a coleção
            </Link>
            <Link
              to="/shop"
              search={{ categoria: "Calçado" }}
              className="group inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.08em] text-white"
            >
              Ver calçado
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Section({
  title,
  items,
  link,
}: {
  title: string;
  items: Product[];
  link: { categoria?: string };
}) {
  if (items.length === 0) return null;
  return (
    <section className="mx-auto max-w-[1440px] px-4 pt-20 md:px-10">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4 border-b border-foreground pb-3">
        <h2 className="section-title text-2xl md:text-3xl">{title}</h2>
        <Link
          to="/shop"
          search={link}
          className="num text-xs text-muted-foreground hover:text-foreground"
        >
          Ver todos
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6">
        {items.slice(0, 8).map((p) => (
          <ProductCard key={p.id} p={p} />
        ))}
      </div>
    </section>
  );
}
