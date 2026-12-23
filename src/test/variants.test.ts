import {
  NO_VARIANTS,
  galleryPhotos,
  initialColor,
  keepSize,
  optionState,
  photoKey,
  photoOfColor,
  purchaseState,
  splitDescription,
  type ProductVariants,
} from "@/lib/variants";
import { toStoreVariants } from "@/server/store-variants";
import { mergeStock } from "@/server/supplier-sync";
import { mapAliExpressProduct } from "@/server/suppliers/aliexpress";

const IMG = "https://ae01.alicdn.com/kf/";
const product = {
  image_url: `${IMG}S1.jpg`,
  gallery: [`${IMG}S1.jpg`, `${IMG}S9.jpg`],
  photo_cutouts: null,
  color_options: ["Preto", "Bege", "Cinzento"],
  size_options: ["M", "L"],
  stock_status: "in_stock",
};
const ref = (color: string, size: string, stock: number, image?: string) => ({
  id: `${color}-${size}`,
  sku: null,
  color,
  size,
  stock,
  available: stock > 0,
  ...(image ? { image } : {}),
});
const data = toStoreVariants(product, [
  ref("Black", "M", 50, `${IMG}S1.jpg_640x640.jpg`),
  ref("Black", "L", 2),
  ref("Beige", "M", 0, `${IMG}S2.jpg`),
  ref("Beige", "L", 9),
  ref("Gray", "M", 0),
  ref("Pink", "M", 40, `${IMG}S7.jpg`),
]);

describe("variantes na loja", () => {
  it("traduz as cores do fornecedor e deixa de fora as que não estão à venda", () => {
    expect(data.known).toBe(true);
    expect(new Set(data.variants.map((v) => v.color))).toEqual(
      new Set(["Preto", "Bege", "Cinzento"]),
    );
    expect(data.colorImages).toEqual({
      Preto: `${IMG}S1.jpg_640x640.jpg`,
      Bege: `${IMG}S2.jpg`,
    });
  });

  it("distingue disponível, últimas unidades, esgotado e inexistente", () => {
    expect(optionState(product, data, { color: "Preto", size: "M" })).toBe("ok");
    expect(optionState(product, data, { color: "Preto", size: "L" })).toBe("low");
    expect(optionState(product, data, { color: "Bege", size: "M" })).toBe("sold_out");
    expect(optionState(product, data, { color: "Cinzento", size: "L" })).toBe("missing");
    expect(optionState(product, data, { color: "Cinzento" })).toBe("sold_out");
  });

  it("sem dados de variantes, vale o estado geral do produto", () => {
    expect(optionState(product, NO_VARIANTS, { color: "Bege", size: "M" })).toBe("ok");
    expect(
      optionState({ ...product, stock_status: "out_of_stock" }, data, { color: "Preto" }),
    ).toBe("sold_out");
    expect(toStoreVariants(product, null)).toEqual(NO_VARIANTS);
  });

  it("junta versões do fornecedor que dão a mesma cor e tamanho", () => {
    const d = toStoreVariants(product, [
      { ...ref("Black", "M", 0), id: "a" },
      { ...ref("Black", "M", 30), id: "b" },
    ]);
    expect(d.variants).toEqual([{ color: "Preto", size: "M", available: true, low: false }]);
  });

  it("ao trocar de cor, só mantém o tamanho que se pode comprar", () => {
    expect(keepSize(product, data, "Bege", "L")).toBe("L");
    expect(keepSize(product, data, "Bege", "M")).toBeUndefined();
  });

  it("o botão pede o que falta e só fica pronto com uma combinação disponível", () => {
    expect(purchaseState(product, data, {})).toEqual({ kind: "choose", missing: "color" });
    expect(purchaseState(product, data, { color: "Preto" })).toEqual({
      kind: "choose",
      missing: "size",
    });
    expect(purchaseState(product, data, { color: "Preto", size: "M" })).toEqual({
      kind: "ready",
      low: false,
    });
    expect(purchaseState(product, data, { color: "Bege", size: "M" }).kind).toBe("sold_out");
    const simple = { ...product, color_options: null, size_options: null };
    expect(purchaseState(simple, NO_VARIANTS, {}).kind).toBe("ready");
  });
});

describe("fotografias por cor", () => {
  it("reconhece a mesma fotografia noutro tamanho e junta as cores que faltam", () => {
    expect(photoKey(`${IMG}S1.jpg_640x640.jpg`)).toBe(photoKey(`${IMG}S1.jpg`));
    const photos = galleryPhotos(product, data);
    // Uma de cada cor primeiro, para ficarem lado a lado; as restantes no fim.
    expect(photos.map((p) => p.color)).toEqual(["Preto", "Bege", undefined]);
    expect(photoOfColor(photos, "Bege")?.src).toBe(`${IMG}S2.jpg`);
    expect(photoOfColor(photos, "Cinzento")).toBeUndefined();
  });

  it("a cor confirmada no painel vale mais do que a do fornecedor", () => {
    const p = {
      ...product,
      photo_cutouts: {
        [`${IMG}S1.jpg`]: {
          tipo: "recorte",
          estado: "aprovado",
          url: "https://x.pt/a.png",
          cor: "Bege",
        },
        [`${IMG}S9.jpg`]: {
          tipo: "recorte",
          estado: "rejeitado",
          url: "https://x.pt/b.png",
          cor: "preto",
        },
        [`${IMG}S8.jpg`]: { tipo: "fundo", estado: "aprovado", cor: "Cor que não existe" },
      },
    };
    const photos = galleryPhotos(p, data);
    expect(photos.map((x) => [x.src, x.color])).toEqual([
      ["https://x.pt/a.png", "Bege"],
      // Sem recorte aprovado, a cor vai buscar a fotografia original.
      [`${IMG}S9.jpg`, "Preto"],
    ]);
  });

  it("abre na cor da fotografia principal, ou sem cor quando não se sabe", () => {
    expect(initialColor(product, data)).toBe("Preto");
    expect(initialColor(product, NO_VARIANTS)).toBeUndefined();
    // Cor sugerida pelo conjunto: só com fotografia dela.
    expect(initialColor(product, data, "Bege")).toBe("Bege");
    expect(initialColor(product, NO_VARIANTS, "Bege")).toBeUndefined();
    const soldOut: ProductVariants = {
      ...data,
      variants: data.variants.map((v) => ({ ...v, available: false })),
    };
    expect(initialColor(product, soldOut)).toBeUndefined();
  });

  it("lê a fotografia da cor na ficha da AliExpress", () => {
    const p = mapAliExpressProduct("1", {
      ae_item_base_info_dto: { subject: "Polo", product_status_type: "onSelling" },
      ae_item_sku_info_dtos: {
        ae_item_sku_info_d_t_o: [
          {
            sku_id: "11",
            sku_available_stock: 5,
            ae_sku_property_dtos: {
              ae_sku_property_d_t_o: [
                {
                  sku_property_name: "Color",
                  sku_property_value: "Black",
                  sku_image: `${IMG}S1.jpg`,
                },
                { sku_property_name: "Size", sku_property_value: "M" },
              ],
            },
          },
        ],
      },
    } as unknown as Parameters<typeof mapAliExpressProduct>[1]);
    expect(p.variants[0]).toMatchObject({ color: "Black", size: "M", image: `${IMG}S1.jpg` });
  });

  it("a sincronização de stock guarda a fotografia nova e não apaga a que existe", () => {
    const saved = [ref("Black", "M", 5, `${IMG}S1.jpg`), ref("Black", "L", 5)];
    const out = mergeStock(saved, [
      { id: "Black-M", sku: null, stock: 3, available: true },
      { id: "Black-L", sku: null, stock: 4, available: true, image: `${IMG}S2.jpg` },
    ]);
    expect(out.map((v) => v.image)).toEqual([`${IMG}S1.jpg`, `${IMG}S2.jpg`]);
  });
});

it("separa a ficha técnica da descrição sem acrescentar nada", () => {
  expect(splitDescription("Camisola leve.\nMaterial: Lã")).toEqual({
    text: "Camisola leve.",
    specs: [["Material", "Lã"]],
  });
});
