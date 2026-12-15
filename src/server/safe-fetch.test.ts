import { afterEach, describe, expect, it, vi } from "vitest";
import { __setResolverForTests, isPrivateIp, readLimited, safeFetch, safeUrl } from "./safe-fetch";

const publicDns = async () => ["93.184.215.14"];

describe("safeFetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    __setResolverForTests(null);
  });

  it("recusa endereços internos", () => {
    for (const u of [
      "http://a.com/x",
      "https://127.0.0.1/x",
      "https://localhost/x",
      "https://db.internal/x",
      "https://[::1]/x",
      "https://user:pw@a.com/x",
      "https://a.com:8080/x",
    ])
      expect(() => safeUrl(u)).toThrow(/inválido/);
    expect(safeUrl("https://ae01.alicdn.com/kf/a.jpg").hostname).toBe("ae01.alicdn.com");
  });

  it("classifica endereços privados e públicos", () => {
    for (const ip of [
      "10.0.0.1",
      "127.0.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "192.168.1.1",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
    ])
      expect(isPrivateIp(ip), ip).toBe(true);
    for (const ip of ["93.184.215.14", "8.8.8.8", "2606:4700::1111"])
      expect(isPrivateIp(ip), ip).toBe(false);
  });

  it("recusa domínios que no DNS apontam para a rede interna", async () => {
    __setResolverForTests(async (h) =>
      h === "rebind.example.com" ? ["169.254.169.254"] : ["93.184.215.14"],
    );
    const fetchSpy = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetchSpy);
    await expect(safeFetch("https://rebind.example.com/x")).rejects.toThrow(/inválido/);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await (await safeFetch("https://ok.example.com/x")).text()).toBe("ok");
  });

  it("segue redirecionamentos públicos e recusa os que levam a uma rede interna", async () => {
    __setResolverForTests(publicDns);
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      seen.push(u);
      expect(init?.redirect).toBe("manual");
      if (u === "https://a.com/1")
        return new Response(null, { status: 302, headers: { location: "/2" } });
      if (u === "https://a.com/2") return new Response("ok");
      if (u === "https://a.com/bad")
        return new Response(null, {
          status: 301,
          headers: { location: "https://169.254.169.254/latest" },
        });
      return new Response(null, { status: 404 });
    });
    expect(await (await safeFetch("https://a.com/1")).text()).toBe("ok");
    expect(seen).toEqual(["https://a.com/1", "https://a.com/2"]);
    await expect(safeFetch("https://a.com/bad")).rejects.toThrow(/inválido/);
  });

  it("pára de ler respostas acima do limite", async () => {
    expect(await readLimited(new Response(new Uint8Array(10)), 10, "grande")).toHaveLength(10);
    await expect(readLimited(new Response(new Uint8Array(11)), 10, "grande")).rejects.toThrow(
      "grande",
    );
    await expect(
      readLimited(new Response("x", { headers: { "content-length": "999999" } }), 10, "grande"),
    ).rejects.toThrow("grande");
  });
});
