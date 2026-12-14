import { describe, expect, it } from "vitest";
import { suggestOutfits } from "./outfits";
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
    expect(paletteFits(navyCamel, ["Camel", "Castanho"])).toBe(false); // duas cores do mesmo lado
    expect(paletteFits(navyCamel, ["Navy", "Camel", "Rosa"])).toBe(false);
    expect(colorInPalette(navyCamel, "Preto")).toBe(true);
    expect(colorInPalette(navyCamel, "Verde")).toBe(false);
    const names = matchingPalettes(["Castanho escuro", "Creme", "Branco"]).map((p) => p.name);
    expect(names).toEqual(["Chocolate e creme", "Rico e marcante", "Quente e terroso"]);
    const look = paletteByName("Quente e terroso")!;
    expect(paletteFits(look, ["Taupe", "Camel", "Marfim"])).toBe(true);
    expect(paletteFits(look, ["Taupe", "Taupe"])).toBe(false); // precisa de 2 cores da paleta
  });

  it("numa paleta de 5 cores junta duas cores do mesmo lado", () => {
    const P = (id: string, category: string, color: string) =>
      ({
        id,
        title: id,
        category,
        garment_type: null,
        gender: "homem",
        color_options: [color],
        image_url: "https://x/a.jpg",
        published: true,
      }) as never;
    const look = paletteByName("Quente e terroso")!;
    // Taupe e camel estão ambos no lado "a" desta paleta.
    const s = suggestOutfits(
      [P("t", "Camisolas", "Taupe"), P("c", "Calças", "Camel"), P("s", "Calçado", "Preto")],
      4,
      [look],
    );
    expect(s.map((x) => x.items.map((i) => i.color))).toEqual([["Taupe", "Camel", "Preto"]]);
  });
});
