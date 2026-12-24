import { describe, expect, it } from "vitest";
import { passwordProblem } from "@/lib/password";

describe("regras da palavra-passe", () => {
  it("aceita uma palavra-passe com os quatro tipos de caracteres", () => {
    expect(passwordProblem("Casaco-azul7")).toBeNull();
  });
  it("diz o que falta", () => {
    expect(passwordProblem("Curta-1")).toBe("Use pelo menos 10 caracteres.");
    expect(passwordProblem("casacoazulescuro")).toBe(
      "Falta uma letra maiúscula, um número e um símbolo (por exemplo ! ou ?).",
    );
    expect(passwordProblem("CasacoAzul77")).toBe("Falta um símbolo (por exemplo ! ou ?).");
  });
  it("não conta letras com acento nem espaços como símbolos", () => {
    expect(passwordProblem("Calção Azul 77")).toContain("símbolo");
  });
});
