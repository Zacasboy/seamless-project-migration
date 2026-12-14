import { describe, expect, it } from "vitest";
import {
  ALL_PALETTES,
  FAMILY_INFO,
  colorInPalette,
  familyOf,
  matchingPalettes,
  paletteByName,
  paletteFits,
} from "./color-palettes";

describe("paletas de cores", () => {
  it("reconhece tons compostos e palavras acentuadas", () => {
    expect(familyOf("Azul claro")).toBe("azul-claro");
    expect(familyOf("Sky blue")).toBe("azul-claro");
    expect(familyOf("Verde sálvia")).toBe("salvia");
    expect(familyOf("Verde-oliva")).toBe("oliva");
    expect(familyOf("Verde esmeralda")).toBe("verde");
    expect(familyOf("Lilás")).toBe("lilas");
    expect(familyOf("Café expresso")).toBe("chocolate");
    expect(familyOf("Cinzento escuro")).toBe("carvao");
    expect(familyOf("Light grey")).toBe("cinzento");
    expect(familyOf("Bordô")).toBe("bordeaux");
    expect(familyOf("Off-white")).toBe("creme");
    expect(familyOf("Mostarda")).toBe("amarelo");
    expect(familyOf("Azul petróleo")).toBe("petroleo");
    expect(familyOf("Tangerina")).toBe("outra");
  });

  it("cada paleta tem nome único e só cores com amostra", () => {
    expect(new Set(ALL_PALETTES.map((p) => p.name)).size).toBe(ALL_PALETTES.length);
    for (const p of ALL_PALETTES)
      for (const f of [...p.a, ...p.b]) expect(FAMILY_INFO[f].hex).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it("verifica se as cores de um conjunto seguem a paleta", () => {
    const navyCamel = paletteByName("Azul-marinho e camel")!;
    expect(paletteFits(navyCamel, ["Navy", "Camel", "Branco"])).toBe(true);
    expect(paletteFits(navyCamel, ["Navy", "Navy"])).toBe(false); // falta o segundo lado
    expect(paletteFits(navyCamel, ["Navy", "Camel", "Rosa"])).toBe(false);
    expect(colorInPalette(navyCamel, "Preto")).toBe(true);
    expect(colorInPalette(navyCamel, "Verde")).toBe(false);
    const names = matchingPalettes(["Castanho escuro", "Creme", "Branco"]).map((p) => p.name);
    expect(names[0]).toBe("Chocolate e creme");
    const look = paletteByName("Quente e terroso")!;
    expect(paletteFits(look, ["Taupe", "Camel", "Marfim"])).toBe(true);
  });
});
