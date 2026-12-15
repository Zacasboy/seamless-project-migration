import { describe, expect, it } from "vitest";
import { colorHex, dominantHex, dressMannequin } from "./mannequin-outfit";

describe("dressMannequin", () => {
  it("veste só as peças escolhidas, por camadas, e não inventa nada", () => {
    const { outfit, skipped } = dressMannequin([
      { productId: "a", role: "cima", title: "Camisa social branca", color: "Branco" },
      { productId: "b", role: "cima", title: "Camisola de lã", color: "Bege" },
      { productId: "c", role: "camada", title: "Blazer", color: "Navy" },
      { productId: "d", role: "calcas", title: "Chinos", color: "Bege" },
      { productId: "e", role: "calcado", title: "Mocassins de couro", color: null, image: "a.png" },
      { productId: "f", role: "acessorio", title: "Cinto de couro" },
    ]);
    expect(outfit.base?.profile.kind).toBe("formal_shirt");
    expect(outfit.mid?.profile.kind).toBe("sweater");
    expect(outfit.outer?.profile.kind).toBe("blazer");
    expect(outfit.lower?.profile.kind).toBe("chinos");
    expect(outfit.feet?.profile.kind).toBe("loafers");
    expect(outfit.feet?.hex).toBeNull();
    expect(outfit.belt?.profile.kind).toBe("belt");
    expect(outfit.base?.hex).toBe(colorHex("Branco"));
    expect(skipped).toEqual([]);
    // Nada além das 6 peças escolhidas.
    expect(Object.keys(outfit)).toHaveLength(6);
    expect(outfit.watch).toBeUndefined();
  });

  it("segunda peça na mesma zona fica de fora com o motivo", () => {
    const { outfit, skipped } = dressMannequin([
      { role: "cima", title: "Polo de algodão" },
      { role: "cima", title: "T-shirt" },
    ]);
    expect(outfit.base?.profile.kind).toBe("polo");
    expect(skipped.map((s) => s.title)).toEqual(["T-shirt"]);
    expect(skipped[0]?.reason).toMatch(/ocupada/);
  });

  it("cardigan sobe para a camada de fora quando a do meio está ocupada", () => {
    const { outfit } = dressMannequin([
      { role: "cima", title: "Camisola de malha" },
      { role: "camada", title: "Cardigan" },
    ]);
    expect(outfit.mid?.profile.kind).toBe("sweater");
    expect(outfit.outer?.profile.kind).toBe("cardigan");
  });

  it("aplica a correção manual do administrador", () => {
    const { outfit } = dressMannequin([
      {
        role: "calcas",
        title: "Calças",
        category: "Calças",
        override: { kind: "jeans", fit: "slim", material: "denim" },
      },
    ]);
    expect(outfit.lower?.profile.kind).toBe("jeans");
    expect(outfit.lower?.fit).toBe("slim");
    expect(outfit.lower?.profile.confidence).toBe(1);
    expect(outfit.lower?.profile.materials).toEqual(["denim"]);
  });
});

describe("dominantHex", () => {
  const px = (...p: number[][]) => p.flat();
  it("ignora transparência e fundo branco", () => {
    expect(dominantHex(px([255, 255, 255, 255], [0, 0, 0, 0], [20, 40, 60, 255]))).toBe("#14283c");
  });
  it("peça quase toda branca fica branca", () => {
    const white = Array.from({ length: 30 }, () => [250, 250, 250, 255]);
    expect(dominantHex(px(...white, [10, 10, 10, 255]))).toBe("#f4f4f2");
  });
  it("sem píxeis visíveis devolve null", () => {
    expect(dominantHex(px([0, 0, 0, 0]))).toBeNull();
  });
});
