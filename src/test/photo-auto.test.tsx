import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach } from "vitest";
import { inScope, PhotoReviewCard } from "@/components/admin/ProductPhotos";
import { alreadyReshot, processProductPhoto } from "@/lib/cutout-flow";
import { keptPhotos, parseEntry, storePhotos, type CutoutMap } from "@/lib/photos";
import { galleryPhotos } from "@/lib/variants";
import { imageType } from "@/server/image-type";
import { parseCutoutCheck, parseFidelity, reshootPrompt } from "@/server/photo-prompts";

const fn = vi.hoisted(() => ({
  replicateCutout: vi.fn(),
  checkCutout: vi.fn(),
  reshootProductPhoto: vi.fn(),
  checkFidelity: vi.fn(),
  setPhotoTreatment: vi.fn(),
  fetchPhotoForCutout: vi.fn(),
  saveCutout: vi.fn(),
}));
vi.mock("@/lib/cutouts.functions", () => fn);
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const A = "https://x.pt/a.jpg";
const B = "https://x.pt/b.jpg";
const check = (o = {}) => ({
  check: { kind: "produto", clean: true, view: "frente", brand: false, reason: "", ...o },
});

beforeEach(() => {
  Object.values(fn).forEach((f) => f.mockReset());
  fn.replicateCutout.mockResolvedValue({ url: "https://x.pt/cut.png", doubtful: false });
  fn.reshootProductPhoto.mockResolvedValue({ url: "https://x.pt/ia.png" });
  fn.checkFidelity.mockResolvedValue({ check: { ok: true, reason: "" } });
  fn.setPhotoTreatment.mockImplementation(async ({ data }) => ({
    photo_cutouts: { [data.photo]: data.value },
  }));
});
const auto = (map: CutoutMap = {}, oneColor = false) =>
  processProductPhoto("p1", A, { engine: "auto", map, oneColor }).then((r) => r.entry);

describe("tratamento automático de uma fotografia", () => {
  it("peça inteira e sozinha: fica o recorte, por verificar", async () => {
    fn.checkCutout.mockResolvedValue(check());
    expect(await auto()).toMatchObject({
      estado: "pendente",
      origem: "replicate",
      url: "https://x.pt/cut.png",
    });
    expect(fn.reshootProductPhoto).not.toHaveBeenCalled();
  });

  it("com pessoa ou mal recortada: cria a imagem, que nunca fica aprovada sozinha", async () => {
    fn.checkCutout.mockResolvedValue(check({ kind: "vestido", clean: false, view: "costas" }));
    expect(await auto()).toMatchObject({
      estado: "pendente",
      origem: "replicate-ia",
      vista: "costas",
      url: "https://x.pt/ia.png",
    });
  });

  it("imagem criada diferente do artigo: descartada, com o motivo", async () => {
    fn.checkCutout.mockResolvedValue(check({ clean: false }));
    fn.checkFidelity.mockResolvedValue({ check: { ok: false, reason: "Falta um bolso." } });
    expect(await auto()).toMatchObject({
      estado: "descartado",
      nota: "Imagem criada diferente do artigo. Falta um bolso.",
    });
  });

  it("tabelas, marcas de terceiros e repetidas são descartadas sem pagar uma imagem", async () => {
    fn.checkCutout.mockResolvedValue(check({ kind: "outro", clean: false }));
    expect((await auto()).estado).toBe("descartado");
    fn.checkCutout.mockResolvedValue(check({ clean: false, brand: true }));
    expect((await auto()).estado).toBe("descartado");
    fn.checkCutout.mockResolvedValue(check({ clean: false }));
    const map: CutoutMap = {
      [B]: {
        url: "https://x.pt/z.png",
        tipo: "recorte",
        estado: "pendente",
        origem: "replicate-ia",
        vista: "frente",
      },
    };
    expect((await auto(map, true)).estado).toBe("descartado");
    expect(fn.reshootProductPhoto).not.toHaveBeenCalled();
  });

  it("pormenores mantêm a original; sem resposta do verificador decide-se à mão", async () => {
    fn.checkCutout.mockResolvedValue(check({ kind: "detalhe", clean: false }));
    expect(await auto({ [A]: { tipo: "fundo", estado: "aprovado" } })).toEqual({
      tipo: "fundo",
      estado: "aprovado",
    });
    fn.checkCutout.mockRejectedValue(new Error("fora"));
    expect(await auto()).toMatchObject({
      estado: "pendente",
      origem: "replicate",
      nota: expect.stringContaining("Sem verificação"),
    });
  });

  it("«Tratar todos» não volta a pagar o que já está resolvido", () => {
    const e = (o: object) => ({ tipo: "recorte", estado: "aprovado", url: A, ...o }) as never;
    const again = [
      undefined,
      e({ tipo: "fundo" }),
      e({ estado: "rejeitado" }),
      e({ estado: "pendente", origem: "replicate" }),
    ];
    const done = [
      e({}),
      e({ estado: "pendente", origem: "replicate-ia" }),
      e({ estado: "descartado" }),
      e({ tipo: "fundo", estado: "descartado" }),
    ];
    expect(again.map((x) => inScope(x, "todas"))).toEqual([true, true, true, true]);
    expect(done.map((x) => inScope(x, "todas"))).toEqual([false, false, false, false]);
    expect(inScope(e({ tipo: "fundo" }), "por-tratar")).toBe(false);
  });

  it("só evita repetir quando sabe que a cor é a mesma", () => {
    const ia = {
      url: B,
      tipo: "recorte",
      estado: "aprovado",
      origem: "replicate-ia",
      vista: "frente",
    } as const;
    expect(alreadyReshot({ [B]: ia }, A, "frente")).toBe(false);
    const preto = {
      [A]: { tipo: "fundo", estado: "aprovado", cor: "Preto" },
      [B]: { ...ia, cor: "Preto" },
    } as CutoutMap;
    expect(alreadyReshot(preto, A, "frente")).toBe(true);
    expect(alreadyReshot(preto, A, "costas")).toBe(false);
    expect(alreadyReshot({ ...preto, [B]: { ...ia, cor: "Verde" } }, A, "frente")).toBe(false);
  });
});

describe("fotografias descartadas na loja", () => {
  const gone = { tipo: "fundo", estado: "descartado" };
  it("saem da loja, mas um artigo nunca fica sem imagem", () => {
    const p = { gallery: [A, B], photo_cutouts: { [A]: gone } };
    expect(storePhotos(p).map((x) => x.src)).toEqual([B]);
    expect(keptPhotos({ gallery: [A, B], photo_cutouts: { [A]: gone, [B]: gone } })).toEqual([A]);
  });

  it("uma cor que só tem uma fotografia descartada continua a mostrá-la", () => {
    const p = {
      gallery: [A, B],
      color_options: ["Preto", "Verde"],
      photo_cutouts: {
        [A]: { ...gone, cor: "Preto" },
        [B]: { tipo: "recorte", estado: "aprovado", url: "https://x.pt/b.png", cor: "Verde" },
      },
    };
    const photos = galleryPhotos(p as never, { colorImages: {} } as never);
    expect(photos.map((x) => [x.color, x.src])).toEqual([
      ["Verde", "https://x.pt/b.png"],
      ["Preto", A],
    ]);
  });

  it("a imagem criada com IA vai assinalada", () => {
    const p = {
      gallery: [A],
      photo_cutouts: {
        [A]: { tipo: "recorte", estado: "aprovado", url: B, origem: "replicate-ia" },
      },
    };
    expect(storePhotos(p)).toEqual([{ src: B, cutout: true, ai: true }]);
  });

  it("no painel, «Recuperar» volta a pôr por verificar", async () => {
    const e = parseEntry({
      tipo: "recorte",
      estado: "descartado",
      url: B,
      origem: "replicate-ia",
      nota: "Falta um bolso.",
      cor: "Preto",
    })!;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PhotoReviewCard
          product={{ id: "p1", title: "Polo" }}
          photo={A}
          entry={e}
          onChange={vi.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Falta um bolso.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Aprovar/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Recuperar/ }));
    await waitFor(() =>
      expect(fn.setPhotoTreatment).toHaveBeenCalledWith({
        data: {
          productId: "p1",
          photo: A,
          value: {
            tipo: "recorte",
            estado: "pendente",
            url: B,
            origem: "replicate-ia",
            cor: "Preto",
          },
        },
      }),
    );
  });
});

describe("respostas do modelo de visão e formato da fotografia", () => {
  it("lê respostas certas e recusa as que não se percebem", () => {
    expect(
      parseCutoutCheck(
        '```json\n{"kind":"worn","clean":false,"view":"back","brand":false,"reason":"Tem braços."}\n```',
      ),
    ).toEqual({
      kind: "vestido",
      clean: false,
      view: "costas",
      brand: false,
      reason: "Tem braços.",
    });
    expect(parseCutoutCheck("não sei")).toBeNull();
    expect(parseCutoutCheck('{"kind":"product"}')).toBeNull();
    expect(parseFidelity('{"same":true,"clean":false,"reason":""}')?.ok).toBe(false);
  });

  it("as instruções proíbem pessoas e alterações à peça", () => {
    const t = reshootPrompt("Polo de malha", "front", "Preto");
    expect(t).toMatch(/Do not add, remove, simplify or improve/);
    expect(t).toMatch(/no person/);
  });

  it("«image/jpg» é JPEG e os bytes valem mais do que o nome", () => {
    expect(imageType("image/jpg", new Uint8Array([1, 2]))).toBe("image/jpeg");
    expect(imageType("application/octet-stream", new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      "image/jpeg",
    );
    expect(
      imageType(
        "image/jpeg",
        new Uint8Array([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]),
      ),
    ).toBe("image/avif");
  });
});
