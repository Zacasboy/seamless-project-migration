import { describe, expect, it } from "vitest";
import { attribute, deviceOf } from "./attribution";

const host = "pallessiani.vercel.app";
const at = (url: string, referrer: string | null = null) => attribute({ url: `https://${host}${url}`, referrer, host });

describe("canal de entrada", () => {
  it("anúncios: gclid, ttclid e UTM pagos", () => {
    expect(at("/?gclid=abc").channel).toBe("pago-google");
    expect(at("/?ttclid=x").channel).toBe("pago-tiktok");
    expect(at("/?utm_source=facebook&utm_medium=paid_social&utm_campaign=Inverno").channel).toBe("pago-meta");
    expect(at("/?utm_source=instagram&utm_medium=cpc").channel).toBe("pago-meta");
    expect(at("/?utm_source=pinterest&utm_medium=cpc").channel).toBe("pago-pinterest");
    expect(at("/?utm_source=bing&utm_medium=cpc").channel).toBe("pago-outro");
    expect(at("/?utm_source=facebook&utm_medium=paid_social&utm_campaign=Inverno").campaign).toBe("inverno");
  });
  it("orgânico pelo referenciador", () => {
    expect(at("/", "https://www.google.pt/").channel).toBe("pesquisa");
    expect(at("/", "https://duckduckgo.com/").channel).toBe("pesquisa");
    expect(at("/", "https://l.instagram.com/").channel).toBe("social");
    expect(at("/", "https://t.co/xyz").channel).toBe("social");
    expect(at("/", "https://pt.pinterest.com/").channel).toBe("social");
    expect(at("/", "https://mail.google.com/").channel).toBe("email");
    expect(at("/", "https://blog.exemplo.pt/artigo").channel).toBe("referencia");
    expect(at("/", "https://blog.exemplo.pt/artigo").source).toBe("blog.exemplo.pt");
    expect(at("/?fbclid=1", null).channel).toBe("social");
  });
  it("email por UTM, direto e novo separador da loja", () => {
    expect(at("/?utm_source=newsletter&utm_medium=email").channel).toBe("email");
    expect(at("/").channel).toBe("direto");
    expect(at("/").source).toBe("(direto)");
    expect(at("/produto/x", `https://${host}/conjuntos`).channel).toBe("interno");
  });
  it("dispositivo pela largura", () => {
    expect([deviceOf(390), deviceOf(900), deviceOf(1440)]).toEqual(["mobile", "tablet", "desktop"]);
  });
});
