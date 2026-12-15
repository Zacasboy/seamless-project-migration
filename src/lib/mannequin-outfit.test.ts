import { describe, expect, it } from "vitest";
import { colorHex, dominantHex, dressMannequin } from "./mannequin-outfit";

describe("dressMannequin", () => {
  it("põe uma peça por zona e deixa de fora acessórios e repetidas", () => {
    const { outfit, skipped } = dressMannequin([
      { role: "cima", title: "Camisa", color: "Branco" },
      { role: "calcas", title: "Calça", color: "Navy" },
      { role: "calcado", title: "Mocassim", color: null, image: "a.png" },
      { role: "cima", title: "Top", color: "Preto" },
      { role: "acessorio", title: "Cinto" },
    ]);
    expect(outfit.cima?.title).toBe("Camisa");
    expect(outfit.cima?.hex).toBe(colorHex("Branco"));
    expect(outfit.calcas?.hex).not.toBeNull();
    expect(outfit.calcado).toEqual({ title: "Mocassim", hex: null, image: "a.png" });
    expect(skipped.map((s) => s.title)).toEqual(["Top", "Cinto"]);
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
