import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

// Verificação em dois passos (TOTP) obrigatória para o painel.
// "configurar": primeira vez (QR code numa app de autenticação). "confirmar": cada novo início de sessão.

export type MfaState = { verified: { id: string; name: string }[]; aal: "aal1" | "aal2" | null };

export async function readMfa(): Promise<MfaState> {
  const [{ data: f }, { data: a }] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  return {
    verified: (f?.totp ?? []).filter((x) => x.status === "verified").map((x) => ({ id: x.id, name: x.friendly_name ?? "App" })),
    aal: (a?.currentLevel as "aal1" | "aal2" | null) ?? null,
  };
}

const friendly = (m: string) =>
  /invalid|expired|code/i.test(m)
    ? "Código errado ou expirado. Use o código que está agora na app (muda a cada 30 segundos)."
    : /rate|too many/i.test(m)
      ? "Demasiadas tentativas. Espere um minuto e tente de novo."
      : "Não foi possível confirmar. Tente de novo.";

export function MfaGate({ state, email, onDone, onSignOut }: { state: MfaState; email: string; onDone: () => void; onSignOut: () => void }) {
  const setup = state.verified.length === 0;
  const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Primeira vez: cria o fator (apaga tentativas antigas por concluir) e mostra o QR code.
  useEffect(() => {
    if (!setup) return;
    let off = false;
    void (async () => {
      const { data: list } = await supabase.auth.mfa.listFactors();
      for (const f of list?.all ?? []) if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Pallessiani ${new Date().toISOString().slice(0, 10)}` });
      if (off) return;
      if (error || !data) setError("Não foi possível preparar a verificação. Atualize a página.");
      else setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    })();
    return () => {
      off = true;
    };
  }, [setup]);

  useEffect(() => input.current?.focus(), [factor]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = code.replace(/\D/g, "");
    if (clean.length !== 6) {
      setError("O código tem 6 algarismos.");
      return;
    }
    const factorId = setup ? factor?.id : state.verified[0]?.id;
    if (!factorId) return;
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: clean });
    setBusy(false);
    if (error) {
      setError(friendly(error.message));
      setCode("");
      input.current?.focus();
    } else onDone();
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <div className="w-full max-w-md border bg-card p-6">
        <p className="font-display text-sm tracking-[0.28em] text-[var(--brand-accent)] uppercase">Pallessiani</p>
        <h1 className="mt-3 text-2xl">{setup ? "Ative a verificação em dois passos" : "Confirme que é você"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {setup
            ? "O painel passa a pedir, além da palavra-passe, um código do seu telemóvel. Assim, mesmo que alguém descubra a palavra-passe, não entra."
            : `Escreva o código de 6 algarismos da app de autenticação (${email}).`}
        </p>

        {setup && (
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
            <li>Instale uma app de autenticação no telemóvel: Google Authenticator, Microsoft Authenticator ou 1Password (gratuitas).</li>
            <li>Na app, adicione uma conta e leia este código QR.</li>
            <li>Escreva abaixo o código de 6 algarismos que a app mostra.</li>
          </ol>
        )}

        {setup && (
          <div className="mt-4 flex flex-col items-center gap-2">
            {factor ? (
              <>
                <img src={factor.qr} alt="Código QR para a app de autenticação" className="h-48 w-48 bg-white p-2" />
                <div className="w-full text-xs">
                  <p className="text-muted-foreground">Chave (guarde-a no gestor de palavras-passe; serve também se não conseguir ler o QR):</p>
                  <code className="mt-1 block break-all bg-[var(--plate)] p-2">{factor.secret}</code>
                </div>
              </>
            ) : (
              !error && <p aria-busy="true" className="text-sm text-muted-foreground">A preparar…</p>
            )}
          </div>
        )}

        <form onSubmit={submit} className="mt-5 space-y-3" noValidate>
          <label htmlFor="mfa-code" className="block text-sm">
            Código de 6 algarismos
          </label>
          <input
            ref={input}
            id="mfa-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={error ? "mfa-err" : undefined}
            className="num h-12 w-full border bg-background px-3 text-center text-2xl tracking-[0.4em]"
          />
          {error && (
            <p id="mfa-err" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy || (setup && !factor)}>
            {busy ? "A confirmar…" : setup ? "Ativar e entrar" : "Entrar no painel"}
          </Button>
        </form>
        <button type="button" onClick={onSignOut} className="mt-4 text-sm text-muted-foreground underline">
          Terminar sessão
        </button>
        {!setup && (
          <p className="mt-4 text-xs text-muted-foreground">
            Perdeu o telemóvel? Siga o plano de recuperação (docs/RECUPERACAO.md) para retirar a verificação pela base de dados.
          </p>
        )}
      </div>
    </main>
  );
}
