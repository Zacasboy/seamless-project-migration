import { describe, expect, it } from "vitest";
import { safeRedirect } from "@/routes/auth";
import { COUNTRY_CODES, countryOf, postalCodeError } from "@/lib/countries";
import { orderInputSchema } from "@/lib/orders.functions";
import { computeChecks } from "@/lib/admin-data";
import { CSP } from "@/lib/security-headers";

const ship = {
  name: "Ana Silva",
  phone: "912345678",
  address: "Rua das Flores 10",
  postal_code: "1000-100",
  city: "Lisboa",
};
const item = { product_id: "11111111-1111-4111-8111-111111111111", quantity: 1 };

describe("redirecionamento após login", () => {
  it("aceita só caminhos internos", () => {
    expect(safeRedirect("/checkout")).toBe("/checkout");
    expect(safeRedirect("/encomendar")).toBe("/checkout");
    expect(safeRedirect("//evil.com")).toBeUndefined();
    expect(safeRedirect("https://evil.com")).toBeUndefined();
    expect(safeRedirect("/../admin")).toBeUndefined();
    expect(safeRedirect("javascript:alert(1)")).toBeUndefined();
  });
});

describe("validação da encomenda", () => {
  it("aceita uma encomenda válida e ignora preços enviados pelo browser", () => {
    const r = orderInputSchema.parse({
      items: [{ ...item, unit_price: 0.01 }],
      shipping: ship,
      acceptTerms: true,
    });
    expect(r.items[0]).not.toHaveProperty("unit_price");
  });
  it("recusa sem aceitar termos, com código postal inválido ou quantidade excessiva", () => {
    expect(
      orderInputSchema.safeParse({ items: [item], shipping: ship, acceptTerms: false }).success,
    ).toBe(false);
    expect(
      orderInputSchema.safeParse({
        items: [item],
        shipping: { ...ship, postal_code: "1000" },
        acceptTerms: true,
      }).success,
    ).toBe(false);
    expect(
      orderInputSchema.safeParse({
        items: [{ ...item, quantity: 50 }],
        shipping: ship,
        acceptTerms: true,
      }).success,
    ).toBe(false);
    expect(
      orderInputSchema.safeParse({ items: [], shipping: ship, acceptTerms: true }).success,
    ).toBe(false);
  });
});

describe("verificações do painel", () => {
  it("assinala fornecedores marcados como ligados sem integração", () => {
    const checks = computeChecks(
      {
        products: [],
        orders: [],
        suppliers: [
          { id: "s", name: "x", connected: true, api_connection_status: "not_configured" },
        ],
        customers: [],
        views: [],
        channels: [],
      },
      true,
    );
    expect(checks.find((c) => c.id === "suppliers")?.state).toBe("fail");
    expect(checks.find((c) => c.id === "migration")?.state).toBe("pass");
    expect(checks.find((c) => c.id === "images")?.state).toBe("none");
  });
});

describe("cabeçalhos de segurança", () => {
  it("impede embutir o site e plugins", () => {
    expect(CSP).toContain("frame-ancestors 'none'");
    expect(CSP).toContain("object-src 'none'");
  });
  it("deixa carregar o CAPTCHA do login", () => {
    const directive = (name: string) => CSP.split("; ").find((d) => d.startsWith(`${name} `));
    expect(directive("script-src")).toContain("https://challenges.cloudflare.com");
    expect(directive("frame-src")).toContain("https://challenges.cloudflare.com");
  });
});

describe("morada noutro país", () => {
  const parse = (over: Record<string, string>) =>
    orderInputSchema.safeParse({
      items: [{ product_id: "0b7c1c52-6a0e-4c55-9b0b-0d4b0f6f1a11", quantity: 1 }],
      shipping: {
        name: "Ana López",
        phone: "+34612345678",
        address: "Calle Mayor 1",
        postal_code: "28001",
        city: "Madrid",
        country: "ES",
        ...over,
      },
      acceptTerms: true,
    });

  it("sem país é Portugal; noutro país pede o código postal e o indicativo de lá", () => {
    expect(parse({}).success).toBe(true);
    expect(parse({ postal_code: "1000-100" }).success).toBe(false);
    expect(parse({ phone: "612345678" }).success).toBe(false);
    expect(parse({ country: "US" }).success).toBe(false);
  });

  it("cada país aceita o seu exemplo e recusa zonas fora do IVA da União", () => {
    expect(COUNTRY_CODES).toHaveLength(29);
    for (const c of COUNTRY_CODES) expect(postalCodeError(c, countryOf(c).example)).toBeNull();
    for (const [c, cp] of [
      ["ES", "35001"],
      ["ES", "51001"],
      ["FR", "97400"],
      ["FI", "22100"],
      ["IT", "23041"],
      ["DE", "78266"],
      ["US", "00901"],
    ] as const)
      expect(postalCodeError(c, cp)).toBe("Ainda não entregamos nesta zona.");
  });
});

describe("morada nos EUA", () => {
  const us = (over: Record<string, string>) =>
    orderInputSchema.safeParse({
      items: [{ product_id: "0b7c1c52-6a0e-4c55-9b0b-0d4b0f6f1a11", quantity: 1 }],
      shipping: {
        name: "John Smith",
        phone: "+1 212 555 0100",
        address: "350 Fifth Avenue",
        postal_code: "10118",
        city: "New York",
        country: "US",
        state: "NY",
        ...over,
      },
      acceptTerms: true,
    });

  it("pede o estado e aceita o ZIP de 5 ou 9 dígitos", () => {
    expect(us({}).success).toBe(true);
    expect(us({ postal_code: "10118-0110" }).success).toBe(true);
    expect(us({ state: "" }).success).toBe(false);
    expect(us({ state: "PR" }).success).toBe(false);
    expect(us({ postal_code: "1011" }).success).toBe(false);
  });
});
