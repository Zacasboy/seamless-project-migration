import { fireEvent, render, screen } from "@testing-library/react";
import { Photo } from "@/components/Photo";
import { OPTIMIZED_SOURCES, photoSet, photoUrl } from "@/lib/images";
import { publicCutouts, storePhotos } from "@/lib/photos";
import { RENAMED_PRODUCTS, renamedProduct } from "@/lib/renamed-products";
import { ADMIN_CSP, CSP, withPageCache, withSecurityHeaders } from "@/lib/security-headers";

const ALI = "https://ae01.alicdn.com/kf/S44c3ddcd4bb04c0aa480b9fb4b332e9ee.jpg";
const CUTOUT =
  "https://fybrptjsdubegufwdsrk.supabase.co/storage/v1/object/public/outfit-cutouts/a/b.png";

afterEach(() => vi.unstubAllEnvs());

describe("tamanhos das fotografias", () => {
  it("AliExpress: o servidor deles faz os tamanhos", () => {
    expect(photoUrl(ALI, 300)).toBe(`${ALI}_480x480q75.jpg_.webp`);
    expect(photoUrl(ALI, 5000)).toBe(`${ALI}_960x960q75.jpg_.webp`);
    expect(photoSet(ALI)).toContain(`${ALI}_220x220q75.jpg_.webp 220w`);
  });

  it("um endereço do AliExpress já com tamanho fica como está", () => {
    expect(photoUrl(`${ALI}_640x640.jpg`, 300)).toBe(`${ALI}_640x640.jpg`);
  });

  it("Supabase: otimizador da Vercel, e só na Vercel", () => {
    vi.stubEnv("VITE_IMAGE_OPTIMIZER", "off");
    expect(photoUrl(CUTOUT, 300)).toBe(CUTOUT);
    expect(photoSet(CUTOUT)).toBeUndefined();
    vi.stubEnv("VITE_IMAGE_OPTIMIZER", "vercel");
    expect(photoUrl(CUTOUT, 300)).toBe(
      `/_vercel/image?url=${encodeURIComponent(CUTOUT)}&w=320&q=75`,
    );
  });

  it("não otimiza sites que não são da loja nem dos fornecedores", () => {
    vi.stubEnv("VITE_IMAGE_OPTIMIZER", "vercel");
    for (const src of [
      "https://example.com/a.png",
      "https://xfybrptjsdubegufwdsrk.supabase.co.evil.com/storage/v1/object/public/a.png",
      "https://fybrptjsdubegufwdsrk.supabase.co/storage/v1/object/sign/a.png",
    ])
      expect(photoUrl(src, 300)).toBe(src);
    for (const s of OPTIMIZED_SOURCES) expect(s.hostname).toMatch(/^\^.*\$$/);
  });

  it("se a versão reduzida falhar, mostra a original, uma só vez", () => {
    render(<Photo src={ALI} sizes="50vw" alt="Mocassins" />);
    const img = screen.getByRole("img", { name: "Mocassins" });
    expect(img).toHaveAttribute("srcset");
    fireEvent.error(img);
    expect(img).toHaveAttribute("src", ALI);
    expect(img).not.toHaveAttribute("srcset");
    fireEvent.error(img);
    expect(img).toHaveAttribute("src", ALI);
  });
});

describe("dados das fotografias enviados à loja", () => {
  const p = {
    gallery: [ALI, "https://x.pt/2.jpg", "https://x.pt/3.jpg", "https://x.pt/4.jpg"],
    photo_cutouts: {
      [ALI]: { tipo: "recorte", estado: "aprovado", url: CUTOUT, origem: "replicate", nota: "ok" },
      "https://x.pt/2.jpg": { tipo: "recorte", estado: "pendente", url: "https://x.pt/p.png" },
      "https://x.pt/3.jpg": { tipo: "fundo", estado: "descartado", nota: "logótipo" },
      "https://x.pt/4.jpg": { tipo: "fundo", estado: "aprovado", cor: "Preto" },
    },
  };

  it("sem notas nem recortes por verificar, e a loja mostra o mesmo", () => {
    const small = publicCutouts(p);
    expect(JSON.stringify(small)).not.toMatch(/nota|p\.png/);
    expect(small["https://x.pt/4.jpg"]?.cor).toBe("Preto");
    expect(storePhotos({ ...p, photo_cutouts: small })).toEqual(storePhotos(p));
  });
});

describe("cache das páginas públicas", () => {
  const html = (init: ResponseInit = {}) =>
    new Response("<html>", { ...init, headers: { "content-type": "text/html", ...init.headers } });
  const cached = (path: string, res = html(), init: RequestInit = {}) =>
    withPageCache(new Request(`https://pallessiani.pt${path}`, init), res).headers.has(
      "vercel-cdn-cache-control",
    );

  it("só páginas iguais para todos", () => {
    for (const path of ["/", "/shop?categoria=Malas", "/outfits", "/product/polo-de-algodao"])
      expect(cached(path)).toBe(true);
    for (const path of [
      "/account",
      "/cart",
      "/checkout",
      "/auth",
      "/admin",
      "/api/x",
      "/order-confirmation",
    ])
      expect(cached(path)).toBe(false);
  });

  it("nunca erros, respostas com cookies ou pedidos com sessão", () => {
    expect(cached("/", html({ status: 500 }))).toBe(false);
    expect(cached("/product/x", html({ status: 404 }))).toBe(false);
    expect(cached("/", html({ headers: { "set-cookie": "a=1" } }))).toBe(false);
    expect(cached("/", html(), { headers: { authorization: "Bearer x" } })).toBe(false);
    expect(cached("/", html(), { method: "POST" })).toBe(false);
  });
});

describe("CSP", () => {
  it("a loja não liga ao computador de quem a visita; só o painel", () => {
    expect(CSP).not.toMatch(/localhost|127\.0\.0\.1|googleapis\.com|gstatic/);
    expect(ADMIN_CSP).toContain("http://127.0.0.1:*");
    vi.stubEnv("NODE_ENV", "production");
    const of = (path: string) =>
      withSecurityHeaders(new Response(""), path).headers.get("content-security-policy");
    expect(of("/admin/photos")).toBe(ADMIN_CSP);
    expect(of("/administrar")).toBe(CSP);
  });
});

describe("endereços dos artigos", () => {
  it("cada antigo leva a um só atual, sem voltas", () => {
    const now = Object.values(RENAMED_PRODUCTS);
    expect(new Set(now).size).toBe(now.length);
    for (const slug of now) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(renamedProduct(slug)).toBeUndefined();
    }
    expect(renamedProduct("constructor")).toBeUndefined();
  });
});
