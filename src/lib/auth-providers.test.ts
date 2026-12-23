import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { googleEnabled } from "./auth-providers";

const reply = (body: unknown, status = 200) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));

describe("Entrada com Google", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://x.supabase.co/");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("só está disponível quando o fornecedor está ativo no Supabase", async () => {
    reply({ external: { google: true } });
    expect(await googleEnabled()).toBe(true);
    expect(fetch).toHaveBeenCalledWith("https://x.supabase.co/auth/v1/settings", {
      headers: { apikey: "sb_publishable_x" },
    });
    reply({ external: { google: false, email: true } });
    expect(await googleEnabled()).toBe(false);
    reply({});
    expect(await googleEnabled()).toBe(false);
  });

  it("falha sem dar o Google como ativo quando o Supabase não responde bem", async () => {
    reply({}, 500);
    await expect(googleEnabled()).rejects.toThrow();
  });
});
