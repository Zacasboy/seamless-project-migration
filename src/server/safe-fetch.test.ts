import { afterEach, describe, expect, it, vi } from "vitest";
import { safeFetch, safeUrl } from "./safe-fetch";

describe("safeFetch", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("recusa endereços internos", () => {
    for (const u of ["http://a.com/x", "https://127.0.0.1/x", "https://localhost/x", "https://db.internal/x", "https://[::1]/x"])
      expect(() => safeUrl(u)).toThrow(/inválido/);
    expect(safeUrl("https://ae01.alicdn.com/kf/a.jpg").hostname).toBe("ae01.alicdn.com");
  });

  it("segue redirecionamentos públicos e recusa os que levam a uma rede interna", async () => {
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      seen.push(u);
      expect(init?.redirect).toBe("manual");
      if (u === "https://a.com/1") return new Response(null, { status: 302, headers: { location: "/2" } });
      if (u === "https://a.com/2") return new Response("ok");
      if (u === "https://a.com/bad") return new Response(null, { status: 301, headers: { location: "https://169.254.169.254/latest" } });
      return new Response(null, { status: 404 });
    });
    expect(await (await safeFetch("https://a.com/1")).text()).toBe("ok");
    expect(seen).toEqual(["https://a.com/1", "https://a.com/2"]);
    await expect(safeFetch("https://a.com/bad")).rejects.toThrow(/inválido/);
  });
});
