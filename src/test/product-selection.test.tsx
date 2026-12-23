import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ProductOptions } from "@/components/product/ProductOptions";
import { PurchaseButton } from "@/components/product/PurchaseButton";
import { useProductSelection } from "@/hooks/use-product-selection";
import type { Product } from "@/lib/products.functions";
import type { ProductVariants } from "@/lib/variants";

const add = vi.hoisted(() => vi.fn());
const fetchVariants = vi.hoisted(() => vi.fn());
vi.mock("@/lib/cart", async (original) => ({
  ...(await original<object>()),
  useCart: () => ({ add }),
}));
vi.mock("@/lib/variants.functions", () => ({
  variantsQuery: (slug: string) => ({
    queryKey: ["variants", slug],
    queryFn: fetchVariants,
    staleTime: 60_000,
  }),
}));

const product = {
  id: "p1",
  slug: "polo",
  title: "Polo",
  price: 20,
  image_url: "https://x.pt/preto.jpg",
  gallery: ["https://x.pt/preto.jpg"],
  color_options: ["Preto", "Bege"],
  size_options: ["M", "L"],
  stock_status: "in_stock",
} as unknown as Product;
const v = (color: string, size: string, available: boolean) => ({
  color,
  size,
  available,
  low: false,
});
const data: ProductVariants = {
  known: true,
  variants: [
    v("Preto", "M", true),
    v("Preto", "L", true),
    v("Bege", "M", false),
    v("Bege", "L", true),
  ],
  colorImages: { Preto: "https://x.pt/preto.jpg", Bege: "https://x.pt/bege.jpg" },
};

function Panel() {
  const s = useProductSelection(product);
  return (
    <>
      <img alt="palco" src={s.photos[s.photoIndex]?.src} />
      <ProductOptions s={s} />
      <PurchaseButton s={s} />
    </>
  );
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const stage = () => screen.getByAltText("palco").getAttribute("src");

beforeEach(async () => {
  add.mockClear();
  fetchVariants.mockReset().mockResolvedValue(data);
  const client = new QueryClient();
  await client.prefetchQuery({ queryKey: ["variants", "polo"], queryFn: fetchVariants });
  render(
    <QueryClientProvider client={client}>
      <Panel />
    </QueryClientProvider>,
  );
});

it("trocar de cor troca a fotografia, limpa o tamanho esgotado e pede outro", () => {
  expect(stage()).toBe("https://x.pt/preto.jpg");
  fireEvent.click(button("M"));
  expect(button("Adicionar ao carrinho")).toBeTruthy();
  fireEvent.click(button("Bege"));
  expect(stage()).toBe("https://x.pt/bege.jpg");
  expect(screen.getByText("O tamanho M não está disponível em Bege.")).toBeTruthy();
  expect(button("Selecionar tamanho")).toBeTruthy();
});

it("dois cliques seguidos juntam uma só peça, com a fotografia da cor", async () => {
  fireEvent.click(button("Bege"));
  fireEvent.click(button("L"));
  const buy = button("Adicionar ao carrinho");
  fireEvent.click(buy);
  fireEvent.click(buy);
  await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
  expect(add.mock.calls[0]![0]).toMatchObject({
    color: "Bege",
    size: "L",
    price: 20,
    image: "https://x.pt/bege.jpg",
  });
});

it("se esgotar entretanto, avisa e não junta ao carrinho", async () => {
  fetchVariants.mockResolvedValue({
    ...data,
    variants: data.variants.map((x) => ({ ...x, available: x.color === "Bege" })),
  });
  fireEvent.click(button("L"));
  await act(async () => void fireEvent.click(button("Adicionar ao carrinho")));
  expect(await screen.findByText(/esgotou entretanto/)).toBeTruthy();
  expect(add).not.toHaveBeenCalled();
});
