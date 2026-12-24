import { afterEach, describe, expect, it, vi } from "vitest";
import { randomId } from "@/lib/track";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("identificador da visita", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("é um UUID v4", () => expect(randomId()).toMatch(V4));

  it("também é válido em navegadores sem randomUUID", () => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real) });
    const ids = Array.from({ length: 200 }, randomId);
    for (const id of ids) expect(id).toMatch(V4);
    expect(new Set(ids).size).toBe(200);
  });
});
