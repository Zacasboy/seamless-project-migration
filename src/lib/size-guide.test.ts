import { describe, expect, it } from "vitest";
import {
  asianLabels,
  formatMeasure,
  hasAsianSizing,
  normalizeSize,
  referenceChart,
  referenceRowFor,
  sizeKind,
  supplierChart,
} from "./size-guide";

// Excertos reais de descrições importadas do AliExpress / CJ.
const MERINO =
  "* Todos os produtos de nossa empresa são tamanho padrão da Ásia, por favor escolha o seu tamanho adequado de acordo com a seguinte carta do tamanho Tamanho Busto (cm) Manga (cm) Comprimento (cm) S 98 25 66 M 100 25 67 L 104 26 68 XL 110 27 69 XXL 114 27 70 XXXL 118 82 71 NOTA 1. Leia por favor";
const CASACO =
  "Cores: Preto, Castanho.Tamanhos: XS, S, M, L, XL, XXL. Guia de tamanhos (cm) Tamanho Peito Comprimento Ombro Manga XS 108 66 44 60 S 112 68 45 61 M 116 70 46 62 L 120 72 47 63 XL 124 74 48 64 XXL 128 76 49 65 O valor indicado";
const CAPUZ =
  "Este é o tamanho asiático, 1 cm = 0,394 polegadas, 1 polegada = 2,54 cm. S: Busto 98, comprimento 65, largura dos ombros 40, comprimento da manga 57. M: Busto 100, comprimento 66, largura dos ombros 41, comprimento da manga 58. L: Busto 104, comprimento 68, largura dos ombros 42, comprimento da manga 59. Como o suéter";
const POLO =
  'Tabela de Tamanhos Medidas em superfície plana. Tamanho Centímetro (cm) Polegada (polegada) Ombro Peito Comprimento Manga Ombro Peito Comprimento Manga M 41 96 63 23 16.1" 37.8" 24.8" 9.1" L 42.5 100 65 23.5 16.7" 39.4" 25.6" 9.3" XL 44 104 67 24 17.3" 40.9" 26.4" 9.4" Informações do Modelo';
const SAPATO =
  "Size Chart size(CM) 35 36 37 38 39 40 41 42 43 EUR 35 36 37 38 38.5 39 40 40.5 41 USA 5 6 6.5 7 8 8.5 9 9.5 10 Foot Width (CM) 7.5 8 8.5 9 9.5 10 10.5 11 11.5 Foot length (CM) 22.5 23 23.5 24 24.5 25 25.5 26 26.5 Purchase Notes: 1. Foot length";
const CJ =
  "Size: S,M,L,XL,XXL Suitable season: Summer Size: Note: 1. Asian sizes are 1 to 2 sizes smaller than European and American people.";

const top = { category: "Camisolas", gender: "homem" };

describe("normalizeSize", () => {
  it("uniformiza etiquetas", () => {
    expect(normalizeSize("Asian XL Label 41")).toBe("XL");
    expect(normalizeSize("2XL")).toBe("XXL");
    expect(normalizeSize("xxxl")).toBe("3XL");
    expect(normalizeSize("XXXXL")).toBe("4XL");
    expect(normalizeSize("42.5")).toBe("42.5");
  });
});

describe("tabela do fornecedor", () => {
  it("linhas com cabeçalho de medidas", () => {
    const c = supplierChart({ ...top, description: MERINO })!;
    expect(c.columns).toEqual(["Peito", "Manga", "Comprimento"]);
    expect(c.rows.map((r) => r.size)).toEqual(["S", "M", "L", "XL", "XXL", "3XL"]);
    expect(c.rows[1]!.values).toEqual([100, 25, 67]);
  });
  it("ignora a lista de tamanhos e lê a tabela a seguir", () => {
    const c = supplierChart({ category: "Casacos", description: CASACO })!;
    expect(c.columns).toEqual(["Peito", "Comprimento", "Ombros", "Manga"]);
    expect(c.rows[0]).toEqual({ size: "XS", values: [108, 66, 44, 60] });
  });
  it("formato «S: Busto 98, comprimento 65…»", () => {
    const c = supplierChart({ ...top, description: CAPUZ })!;
    expect(c.columns).toEqual(["Peito", "Comprimento", "Ombros", "Manga"]);
    expect(c.rows.map((r) => r.size)).toEqual(["S", "M", "L"]);
    expect(c.rows[2]!.values).toEqual([104, 68, 42, 59]);
  });
  it("cm e polegadas lado a lado: fica só a parte em cm", () => {
    const c = supplierChart({ category: "Camisas", description: POLO })!;
    expect(c.columns).toEqual(["Ombros", "Peito", "Comprimento", "Manga"]);
    expect(c.rows[1]!.values).toEqual([42.5, 100, 65, 23.5]);
  });
  it("calçado em séries", () => {
    const c = supplierChart({ category: "Calçado", description: SAPATO })!;
    expect(c.columns).toEqual(["EU", "EUA", "Largura do pé", "Comprimento do pé"]);
    expect(c.metric).toEqual([false, false, true, true]);
    expect(c.rows[4]).toEqual({ size: "39", values: [38.5, 8, 9.5, 24.5] });
  });
  it("formato das descrições revistas «Medidas (a / b): S – 98 / 66 cm»", () => {
    const description =
      "Polo de malha.\nMaterial: viscose\nMedidas (ombros / peito / comprimento / manga):\nM – 41 / 96 / 63 / 23 cm\nL – 42,5 / 100 / 65 / 23,5 cm\nXL – 44 / 104 / 67 / 24 cm\nReferência: 178 cm e 62 kg veste L.";
    const c = supplierChart({ category: "Camisas", description })!;
    expect(c.columns).toEqual(["Ombros", "Peito", "Comprimento", "Manga"]);
    expect(c.rows).toEqual([
      { size: "M", values: [41, 96, 63, 23] },
      { size: "L", values: [42.5, 100, 65, 23.5] },
      { size: "XL", values: [44, 104, 67, 24] },
    ]);
    const two = supplierChart({
      ...top,
      description:
        "Medidas (peito / comprimento):\nS – 98 / 66 cm\nXXXL – 118 / 71 cm\nTamanhos asiáticos",
    })!;
    expect(two.rows.map((r) => r.size)).toEqual(["S", "3XL"]);
  });
  it("sem tabela não inventa", () => {
    expect(supplierChart({ ...top, description: CJ })).toBeNull();
    expect(supplierChart({ ...top, description: "Cachecol 200x70 cm, 4 cores" })).toBeNull();
    expect(supplierChart({ ...top, description: "" })).toBeNull();
  });
});

describe("tamanhos asiáticos", () => {
  it("deteta avisos em PT e EN e etiquetas Asian", () => {
    expect(hasAsianSizing({ description: MERINO })).toBe(true);
    expect(hasAsianSizing({ description: CJ })).toBe(true);
    expect(
      hasAsianSizing({ description: "Este produto é de tamanho chinês, 1-3 tamanhos menores" }),
    ).toBe(true);
    expect(hasAsianSizing({ size_options: ["Asian M Label 39"] })).toBe(true);
    expect(hasAsianSizing({ description: CASACO })).toBe(false);
  });
  it("etiqueta asiática 1 a 2 tamanhos acima", () => {
    expect(asianLabels("M")).toEqual(["L", "XL"]);
    expect(asianLabels("XL")).toEqual(["XXL", "3XL"]);
  });
});

describe("tabela de referência", () => {
  it("escolhe a tabela pelo tipo de peça", () => {
    expect(sizeKind({ category: "Calçado" })).toBe("shoes");
    expect(sizeKind({ category: "Calças" })).toBe("bottoms");
    expect(sizeKind({ category: "Vestidos", garment_type: "Saias" })).toBe("bottoms");
    expect(sizeKind({ category: "Acessórios" })).toBeNull();
    expect(
      referenceChart({ category: "Camisas", gender: "mulher" })!.columns.map((c) => c.label),
    ).toContain("Anca");
  });
  it("calças com tamanhos de cintura usam a própria polegada", () => {
    const c = referenceChart({
      category: "Calças",
      gender: "homem",
      size_options: ["30", "32", "34"],
    })!;
    expect(c.rows.map((r) => r.cells)).toEqual([
      ["W30", 46, 76],
      ["W32", 48, 81],
      ["W34", 50, 86],
    ]);
  });
  it("destaca a linha do tamanho escolhido", () => {
    const tops = referenceChart(top)!;
    expect(referenceRowFor(tops, "M", false)).toEqual(["M"]);
    // Etiqueta asiática XL = M ou L europeu.
    expect(referenceRowFor(tops, "XL", true)).toEqual(["M", "L"]);
    const shoes = referenceChart({ category: "Calçado" })!;
    expect(referenceRowFor(shoes, "42.5", false)).toEqual(["42"]);
    expect(referenceRowFor(shoes, "50", false)).toEqual([]);
  });
  it("converte cm em polegadas", () => {
    expect(formatMeasure([92, 96], "cm")).toBe("92–96");
    expect(formatMeasure(25.4, "in")).toBe("10");
    expect(formatMeasure(null, "cm")).toBe("—");
  });
});
