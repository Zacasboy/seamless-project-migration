import { describe, expect, it } from "vitest";
import { LOW_CONFIDENCE, classifyGarment } from "./classify";
import { TEMPLATES, matchTemplate } from "./registry";
import { PBR } from "./materials";
import { lowerPattern, ringAt, upperPattern } from "./body";

// Produtos reais do catálogo (nome, categoria, subcategoria e excerto da descrição do fornecedor).
const REAL = {
  poloPoliester: {
    title: "Polo de poliéster",
    category: "Camisas",
    garment_type: "Polos",
    description:
      "Nome da marca: NONE\nEstilo: Casual\nMaterial: Poliéster\nComprimento da manga (cm): Cheio\nArtesanato de Tecelagem: tricô",
  },
  poloAlgodao: {
    title: "Polo de algodão",
    category: "Camisas",
    garment_type: "Polos",
    description: "esta camisa polo de malha 100% algodão apresenta uma técnica de malha waffle 3D",
  },
  camisolaLa: {
    title: "Camisola de lã",
    category: "Camisolas",
    garment_type: "Camisolas",
    description: "Informação do produto * 100% lã merino extrafina da Austrália.",
  },
  casacoCouro: {
    title: "Casaco de Couro",
    category: "Casacos",
    garment_type: "Casacos",
    description: "",
  },
  peleSintetica: {
    title: "Casaco de pele sintética",
    category: "Casacos",
    garment_type: "Casacos",
    description:
      "Jaqueta Casual com Gola Dobrada Casaco de manga comprida com gola dobrada. Tecido: 100% poliéster.",
  },
  blusaoCapuz: {
    title: "Blusão de poliéster com capuz",
    category: "Casacos",
    garment_type: "Blusões",
    description: "Material: Poliéster\nTipo de fecho: Zíper\nCom capuz: Não",
  },
  calcasSociais: {
    title: "Calças sociais",
    category: "Calças",
    garment_type: "Sociais",
    description: "",
  },
  calcas: { title: "Calças", category: "Calças", garment_type: "Casuais", description: "" },
  sapatosCouro: {
    title: "Sapatos de couro",
    category: "Calçado",
    garment_type: "Sapatos",
    description: "Sapatos Sociais Formais Estes sapatos são perfeitos para ambientes formais",
  },
  mocassinsCamurca: {
    title: "Mocassins de camurça",
    category: "Calçado",
    garment_type: "Mocassins",
    description: "",
  },
  cachecol: {
    title: "Cachecol de Lã com Franjas",
    category: "Acessórios",
    garment_type: "Cachecóis",
    description: "Material: Mistura de lã",
  },
  meioFecho: {
    title: "Camisola de malha com meio fecho",
    category: "Camisolas",
    garment_type: "Camisolas",
    description: "",
  },
};

describe("reconhecimento do tipo de peça", () => {
  it("polo é polo, não camisa genérica", () => {
    expect(classifyGarment(REAL.poloPoliester).kind).toBe("polo");
    expect(classifyGarment(REAL.poloAlgodao).kind).toBe("polo");
  });
  it("camisa formal é camisa formal", () => {
    expect(
      classifyGarment({ title: "Camisa social", category: "Camisas", garment_type: "Camisas" })
        .kind,
    ).toBe("formal_shirt");
    expect(classifyGarment({ title: "Formal dress shirt slim fit" }).kind).toBe("formal_shirt");
  });
  it("camisola de lã é malha", () => {
    const p = classifyGarment(REAL.camisolaLa);
    expect(p.kind).toBe("sweater");
    expect(p.materials).toContain("wool");
  });
  it("blusão de couro distingue-se de camisola", () => {
    expect(classifyGarment(REAL.casacoCouro).kind).toBe("leather_jacket");
    expect(classifyGarment(REAL.peleSintetica).kind).toBe("leather_jacket");
    expect(classifyGarment(REAL.camisolaLa).kind).not.toBe("leather_jacket");
  });
  it("chinos, ganga e calças formais são diferentes", () => {
    expect(classifyGarment({ title: "Chinos slim" }).kind).toBe("chinos");
    expect(classifyGarment({ title: "Calças de ganga" }).kind).toBe("jeans");
    expect(classifyGarment(REAL.calcasSociais).kind).toBe("formal_trousers");
    expect(classifyGarment(REAL.calcas).kind).toBe("casual_trousers");
  });
  it("calçado: mocassins, sapatos sociais, sapatilhas", () => {
    expect(classifyGarment(REAL.mocassinsCamurca).kind).toBe("loafers");
    expect(classifyGarment(REAL.sapatosCouro).kind).toBe("derby");
    expect(classifyGarment({ title: "Sapatilhas brancas" }).kind).toBe("sneakers");
  });
  it("acessórios", () => {
    expect(classifyGarment(REAL.cachecol).kind).toBe("scarf");
    expect(classifyGarment({ title: "Cinto de couro fivela quadrada" }).kind).toBe("belt");
    expect(classifyGarment({ title: "Relógio clássico" }).kind).toBe("watch");
  });
  it("sem dados suficientes, a confiança fica baixa e pede revisão", () => {
    const p = classifyGarment({ title: "Artigo 123" });
    expect(p.confidence).toBeLessThan(LOW_CONFIDENCE);
    expect(matchTemplate(p).status).toBe("precisa_revisao");
  });
  it("contradições entre nome e ficha ficam assinaladas", () => {
    const p = classifyGarment(REAL.blusaoCapuz);
    expect(p.conflicts.join(" ")).toMatch(/capuz/);
    expect(matchTemplate(p).status).toBe("precisa_revisao");
  });
});

describe("construção", () => {
  it("lê a manga da ficha do fornecedor", () => {
    expect(classifyGarment(REAL.poloPoliester).sleeve).toBe("long");
    expect(classifyGarment({ title: "Polo" }).sleeve).toBe("short");
  });
  it("meio fecho e fecho de correr", () => {
    expect(classifyGarment(REAL.meioFecho).neckline).toBe("half_zip");
    expect(classifyGarment(REAL.blusaoCapuz).closure).toBe("zip");
  });
});

describe("reconhecimento do material", () => {
  it("distingue fabricante, nome e tipo", () => {
    expect(classifyGarment(REAL.poloPoliester).materialSource).toBe("fabricante");
    expect(classifyGarment(REAL.mocassinsCamurca).materialSource).toBe("nome");
    expect(classifyGarment(REAL.mocassinsCamurca).materials).toEqual(["suede"]);
    const jeans = classifyGarment({ title: "Jeans" });
    expect(jeans.materials).toEqual(["denim"]);
    expect(jeans.materialSource).toBe("tipo");
  });
  it("pele sintética não passa por couro verdadeiro", () => {
    const p = classifyGarment(REAL.peleSintetica);
    expect(p.materials[0]).toBe("faux_leather");
    expect(p.materials).not.toContain("leather");
  });
  it("mistura de lã é mistura", () => {
    const p = classifyGarment(REAL.cachecol);
    expect(p.materials).toContain("wool");
    expect(p.blend).toBe(true);
  });
  it("algodão e lã têm materiais PBR diferentes; couro e ganga também", () => {
    expect(PBR.cotton).not.toEqual(PBR.wool);
    expect(PBR.leather.weave).not.toBe(PBR.denim.weave);
    expect(PBR.leather.roughness).toBeLessThan(PBR.denim.roughness);
    expect(PBR.leather.clearcoat).toBeGreaterThan(PBR.denim.clearcoat);
  });
});

describe("corte", () => {
  it("lê o corte do nome e marca quando é estimado", () => {
    expect(classifyGarment({ title: "Chinos slim fit" }).fit).toBe("slim");
    expect(classifyGarment({ title: "Calças wide leg" }).fit).toBe("wide");
    expect(classifyGarment({ title: "T-shirt oversized" }).fit).toBe("oversized");
    const est = classifyGarment({ title: "Calças de ganga" });
    expect(est.fitEstimated).toBe(true);
    expect(est.fit).toBe("straight");
  });
  it("slim e regular têm proporções visivelmente diferentes", () => {
    const slim = upperPattern({
      kind: "formal_shirt",
      fit: "slim",
      sleeve: "long",
      neckline: "shirt_collar",
      layer: 0,
      tucked: false,
    });
    const reg = upperPattern({
      kind: "formal_shirt",
      fit: "regular",
      sleeve: "long",
      neckline: "shirt_collar",
      layer: 0,
      tucked: false,
    });
    expect(ringAt(reg.torso, 0.25).rx - ringAt(slim.torso, 0.25).rx).toBeGreaterThan(0.015);
    expect(ringAt(reg.torso, 0.35).rx - ringAt(slim.torso, 0.35).rx).toBeGreaterThan(0.008);
  });
  it("relaxed e oversized distinguem-se (volume e ombro descaído)", () => {
    const rel = upperPattern({
      kind: "tshirt",
      fit: "relaxed",
      sleeve: "short",
      neckline: "crew",
      layer: 0,
      tucked: false,
    });
    const ovs = upperPattern({
      kind: "tshirt",
      fit: "oversized",
      sleeve: "short",
      neckline: "crew",
      layer: 0,
      tucked: false,
    });
    expect(ringAt(ovs.torso, 0.3).rx).toBeGreaterThan(ringAt(rel.torso, 0.3).rx + 0.01);
    expect(ovs.shoulderDrop).toBeGreaterThan(rel.shoulderDrop);
    expect(ovs.hemY).toBeLessThan(rel.hemY);
  });
  it("straight e wide-leg dão pernas diferentes", () => {
    const st = lowerPattern({ kind: "formal_trousers", fit: "straight" });
    const wd = lowerPattern({ kind: "formal_trousers", fit: "wide" });
    const hem = (p: typeof st) => p.shin![p.shin!.length - 1]!;
    expect(hem(wd).rz).toBeGreaterThan(hem(st).rz + 0.03);
    // Straight: largura quase constante do joelho à bainha.
    expect(Math.abs(hem(st).rx - st.shin![0]!.rx)).toBeLessThan(0.006);
  });
  it("tapered estreita na bainha", () => {
    const tp = lowerPattern({ kind: "joggers", fit: "tapered" });
    expect(tp.shin![tp.shin!.length - 1]!.rx).toBeLessThan(tp.shin![0]!.rx - 0.015);
  });
});

describe("correspondência produto → molde 3D", () => {
  const tpl = (p: Parameters<typeof classifyGarment>[0]) =>
    matchTemplate(classifyGarment(p)).template.id;
  it("cada produto recebe o molde do seu tipo", () => {
    expect(tpl({ title: "Camisa social branca" })).toBe("top.shirt");
    expect(tpl(REAL.poloAlgodao)).toBe("top.polo");
    expect(tpl(REAL.camisolaLa)).toBe("top.knit");
    expect(tpl(REAL.casacoCouro)).toBe("outer.jacket");
    expect(tpl({ title: "Chinos" })).toBe("lower.chino");
    expect(tpl(REAL.calcasSociais)).toBe("lower.tailored");
    expect(tpl({ title: "Calças de ganga" })).toBe("lower.jeans");
    expect(tpl({ title: "Sapatilhas" })).toBe("feet.sneaker");
    expect(tpl(REAL.mocassinsCamurca)).toBe("feet.loafer");
  });
  it("categorias diferentes não partilham o mesmo molde", () => {
    const ids = [
      tpl(REAL.poloAlgodao),
      tpl(REAL.camisolaLa),
      tpl(REAL.casacoCouro),
      tpl({ title: "Calças de ganga" }),
      tpl(REAL.calcasSociais),
      tpl(REAL.mocassinsCamurca),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("nunca se marca como verificado sozinho", () => {
    for (const p of Object.values(REAL))
      expect(matchTemplate(classifyGarment(p)).status).not.toBe("verificado");
  });
  it("cada tipo de peça tem um molde no registo", () => {
    const kinds = new Set(TEMPLATES.flatMap((t) => t.kinds));
    for (const k of [
      "tshirt",
      "polo",
      "formal_shirt",
      "sweater",
      "hoodie",
      "cardigan",
      "blazer",
      "leather_jacket",
      "coat",
      "waistcoat",
      "jeans",
      "chinos",
      "cargo",
      "shorts",
      "joggers",
      "sneakers",
      "loafers",
      "oxford",
      "boots",
      "belt",
      "watch",
      "sunglasses",
      "scarf",
      "tie",
      "hat",
      "bag",
    ]) {
      expect(kinds.has(k as never)).toBe(true);
    }
  });
});

describe("encaixe no corpo", () => {
  it("cada camada fica por fora da anterior (sem atravessar)", () => {
    const shirt = upperPattern({
      kind: "formal_shirt",
      fit: "regular",
      sleeve: "long",
      neckline: "shirt_collar",
      layer: 0,
      tucked: false,
    });
    const knit = upperPattern({
      kind: "sweater",
      fit: "regular",
      sleeve: "long",
      neckline: "crew",
      layer: 1,
      tucked: false,
    });
    const coat = upperPattern({
      kind: "blazer",
      fit: "regular",
      sleeve: "long",
      neckline: "lapel",
      layer: 2,
      tucked: false,
    });
    for (const y of [0.05, 0.2, 0.35, 0.42]) {
      expect(ringAt(knit.torso, y).rx).toBeGreaterThan(ringAt(shirt.torso, y).rx);
      expect(ringAt(coat.torso, y).rx).toBeGreaterThan(ringAt(knit.torso, y).rx);
    }
  });
  it("parte de cima por fora fica por cima do cós e da bacia das calças, em qualquer corte", () => {
    for (const fit of ["slim", "regular", "relaxed", "oversized"] as const) {
      const top = upperPattern({
        kind: "polo",
        fit,
        sleeve: "short",
        neckline: "polo_collar",
        layer: 0,
        tucked: false,
      });
      for (const lf of ["slim", "regular", "relaxed", "wide"] as const) {
        const pants = lowerPattern({ kind: "chinos", fit: lf });
        for (const r of pants.seat.filter((q) => q.y > top.hemY + 0.005)) {
          expect(ringAt(top.torso, r.y).rx).toBeGreaterThan(r.rx + 0.003);
        }
      }
    }
  });
  it("calças: cintura, bacia e comprimento até ao tornozelo", () => {
    const p = lowerPattern({ kind: "chinos", fit: "regular" });
    expect(p.waistY).toBeGreaterThan(0.1);
    expect(p.hemY).toBeLessThan(-0.38);
    const sh = lowerPattern({ kind: "shorts", fit: "regular" });
    expect(sh.shin).toBeNull();
  });
});
