import { describe, expect, it } from "vitest";
import { requireAdmin } from "./admin-guard";

const db = (admin: boolean) => ({ rpc: async () => ({ data: admin, error: null }) }) as never;

describe("proteção do painel no servidor", () => {
  it("exige administrador com verificação em dois passos (aal2)", async () => {
    await expect(requireAdmin({ supabase: db(true), userId: "u", claims: { aal: "aal2" } })).resolves.toBeUndefined();
    await expect(requireAdmin({ supabase: db(true), userId: "u", claims: { aal: "aal1" } })).rejects.toThrow(/dois passos/);
    await expect(requireAdmin({ supabase: db(true), userId: "u" })).rejects.toThrow(/dois passos/);
    await expect(requireAdmin({ supabase: db(false), userId: "u", claims: { aal: "aal2" } })).rejects.toThrow(/administradores/);
  });
});
