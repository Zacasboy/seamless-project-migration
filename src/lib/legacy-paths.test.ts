import { describe, expect, it } from "vitest";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { QueryClient } from "@tanstack/react-query";
import { routeTree } from "@/routeTree.gen";
import { currentPath, legacyRedirect } from "./legacy-paths";

const OLD = [
  ["/home", "/"],
  ["/loja", "/shop"],
  ["/produto/casaco-la", "/product/casaco-la"],
  ["/carrinho", "/cart"],
  ["/encomendar", "/checkout"],
  ["/obrigado", "/order-confirmation"],
  ["/conta", "/account"],
  ["/conjuntos", "/outfits"],
  ["/contacto", "/contact"],
  ["/termos", "/terms-and-conditions"],
  ["/privacidade", "/privacy-policy"],
  ["/admin/agentes", "/admin/agents"],
  ["/admin/encomendas", "/admin/orders"],
  ["/admin/produtos", "/admin/products"],
  ["/admin/importar", "/admin/import"],
  ["/admin/colecoes", "/admin/collections"],
  ["/admin/conjuntos", "/admin/outfits"],
  ["/admin/fotografias", "/admin/photos"],
  ["/admin/clientes", "/admin/customers"],
  ["/admin/canais", "/admin/channels"],
  ["/admin/trafego", "/admin/traffic"],
  ["/admin/fornecedores", "/admin/suppliers"],
  ["/admin/utilizadores", "/admin/users"],
  ["/admin/definicoes", "/admin/settings"],
] as const;

const get = (path: string, init?: RequestInit) =>
  legacyRedirect(new Request(`https://pallessiani.pt${path}`, init));

describe("endereços antigos", () => {
  it.each(OLD)("%s passa para %s, que tem página", (from, to) => {
    expect(currentPath(from)).toBe(to);
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes(to).at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("redireciona de forma permanente e mantém os parâmetros", () => {
    const r = get("/obrigado?encomenda=abc&utm_source=email");
    expect(r?.status).toBe(301);
    expect(r?.headers.get("Location")).toBe("/order-confirmation?encomenda=abc&utm_source=email");
    expect(get("/loja/")?.headers.get("Location")).toBe("/shop");
  });

  it("não mexe nos endereços atuais, na API nem nos envios de dados", () => {
    for (const p of [
      "/",
      "/shop",
      "/auth",
      "/admin",
      "/admin/bi",
      "/api/stripe/webhook",
      "/constructor",
      "/lojas",
    ])
      expect(get(p)).toBeUndefined();
    expect(get("/loja", { method: "POST" })).toBeUndefined();
  });

  it("nunca redireciona para outro site", () => {
    for (const p of [
      "/home//evil.com",
      "/loja//evil.com",
      "//evil.com/loja",
      "/produto//evil.com",
    ]) {
      const to = get(p)?.headers.get("Location") ?? "/";
      expect(new URL(to, "https://pallessiani.pt").host).toBe("pallessiani.pt");
    }
  });
});
