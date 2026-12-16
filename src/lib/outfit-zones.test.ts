import { boxToZone, imageToBoard, parseDetection, zoneOf } from "./outfit-zones";

describe("zonas clicáveis sobre a fotografia por IA", () => {
  it("converte a caixa 0–1000 [ymin, xmin, ymax, xmax] em % com margem", () => {
    expect(boxToZone([100, 200, 600, 500], 0)).toEqual({ x: 20, y: 10, w: 30, h: 50, origem: "ia" });
    expect(boxToZone([100, 200, 600, 500])).toEqual({ x: 19, y: 9, w: 32, h: 52, origem: "ia" });
    expect(boxToZone([0, 0, 5, 5])).toBeNull();
    expect(boxToZone("x")).toBeNull();
  });

  it("lê a resposta do modelo, mesmo dentro de ```json, e liga cada caixa à peça certa", () => {
    const text =
      '```json\n{"pieces":[{"id":"p2","found":true,"box":[500,300,900,700]},{"id":"p1","found":true,"box":[100,250,550,750]},{"id":"p3","found":false}],' +
      '"extras":[{"label":"grey knit sweater","box":[150,400,450,600],"catalog":"c2"},{"label":"belt","box":[540,400,560,600],"catalog":null}]}\n```';
    const d = parseDetection(text, ["casaco", "calcas", "sapatos"], ["polo", "malha"]);
    expect(d.zones["casaco"]).toMatchObject({ x: 24, y: 9 });
    expect(d.zones["calcas"]).toMatchObject({ x: 29, y: 49 });
    expect(d.missing).toEqual(["sapatos"]);
    expect(d.extras).toEqual([
      { label: "grey knit sweater", productId: "malha", zone: expect.objectContaining({ x: 39 }) },
      { label: "belt", productId: undefined, zone: expect.objectContaining({ y: 53 }) },
    ]);
  });

  it("aponta peças diferentes do produto (ex.: capuz inventado)", () => {
    const d = parseDetection('{"pieces":[{"id":"p1","found":true,"box":[100,100,500,500],"same":false,"diff":"has a hood"},{"id":"p2","found":true,"box":[500,100,900,500],"same":true}],"extras":[]}', ["polo", "calcas"]);
    expect(d.mismatches).toEqual([{ key: "polo", diff: "has a hood" }]);
  });

  it("recusa respostas sem JSON", () => {
    expect(() => parseDetection("não sei", ["a"])).toThrow(/resposta válida/);
  });

  it("ajusta a zona ao corte do quadro 4:5 quando a imagem tem outro formato", () => {
    const z = { x: 0, y: 0, w: 50, h: 100 };
    expect(imageToBoard(z, 0.8)).toEqual(z);
    // Imagem quadrada num quadro 4:5: corta 12,5 % de cada lado.
    expect(imageToBoard(z, 1)).toEqual({ x: 0, y: 0, w: 50, h: 100 });
    expect(imageToBoard({ x: 25, y: 0, w: 50, h: 100 }, 1)).toEqual({ x: 18.8, y: 0, w: 62.5, h: 100 });
  });

  it("a zona nova tem prioridade; a antiga (altura guardada) ainda serve", () => {
    expect(zoneOf({ x: 1, y: 2, w: 3, zone: { x: 5, y: 6, w: 7, h: 8 } })).toEqual({ x: 5, y: 6, w: 7, h: 8 });
    expect(zoneOf({ x: 1, y: 2, w: 3, h: 4 })).toMatchObject({ x: 1, y: 2, w: 3, h: 4 });
    expect(zoneOf({ x: 1, y: 2, w: 3 })).toBeNull();
  });
});
