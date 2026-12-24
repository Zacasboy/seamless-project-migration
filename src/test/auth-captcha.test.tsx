import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Captcha } from "@/components/Turnstile";

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
}));
const widget = vi.hoisted(() => ({ change: (_: unknown) => {}, mounts: 0 }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
vi.mock("@/components/StoreLayout", () => ({
  StoreLayout: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/Turnstile", async () => {
  const { useEffect } = await import("react");
  return {
    Turnstile: ({ onChange }: { onChange: (c: Captcha) => void }) => {
      useEffect(() => {
        widget.mounts++;
        onChange({ status: "loading" });
      }, []); // eslint-disable-line react-hooks/exhaustive-deps
      widget.change = onChange as (c: unknown) => void;
      return null;
    },
  };
});
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useNavigate: () => vi.fn(),
  createFileRoute: () => (options: object) => ({ ...options, options, useSearch: () => ({}) }),
}));

import { Route } from "@/routes/auth";

const Page = (Route as unknown as { options: { component: () => ReactNode } }).options.component;
const say = (c: Captcha) => act(() => widget.change(c));

function open() {
  render(<Page />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ana@exemplo.pt" } });
  fireEvent.change(screen.getByLabelText("Palavra-passe"), { target: { value: "Casaco-azul7" } });
}
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

describe("CAPTCHA ao entrar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    widget.mounts = 0;
    auth.signInWithPassword.mockResolvedValue({ error: new Error("Invalid login credentials") });
  });

  it("não envia nada antes de a verificação terminar", () => {
    open();
    submit();
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("verificação de segurança");
  });

  it("envia o código e pede outro depois de cada tentativa", async () => {
    open();
    say({ status: "ok", token: "codigo-1" });
    submit();
    await waitFor(() => expect(widget.mounts).toBe(2));
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "ana@exemplo.pt",
      password: "Casaco-azul7",
      options: { captchaToken: "codigo-1" },
    });
    submit();
    expect(auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it("deixa o Supabase decidir quando o widget não carrega", async () => {
    auth.signInWithPassword.mockResolvedValue({
      error: new Error("captcha protection: request disallowed (no captcha_token found)"),
    });
    open();
    say({ status: "failed" });
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("não é um robô");
  });
});
