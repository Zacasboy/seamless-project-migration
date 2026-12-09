import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/admin/AdminHeader";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

/**
 * Dispositivos da verificação em dois passos da conta atual.
 * Permite juntar um segundo (gestor de palavras-passe ou outro telemóvel) para não depender de um só,
 * e retirar um dispositivo perdido desde que fique pelo menos outro.
 */
export function MfaDevices() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["mfa", "factors"],
    queryFn: async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      return (data?.totp ?? []).filter((f) => f.status === "verified");
    },
  });
  const [adding, setAdding] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = q.data ?? [];

  async function start() {
    setError("");
    setBusy(true);
    // Limpa tentativas antigas por concluir.
    const { data: all } = await supabase.auth.mfa.listFactors();
    for (const f of all?.all ?? []) if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const label = name.trim() || `Dispositivo ${list.length + 1}`;
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `${label} · ${new Date().toISOString().slice(0, 10)}` });
    setBusy(false);
    if (error || !data) {
      setError(/friendly/i.test(error?.message ?? "") ? "Já existe um dispositivo com esse nome. Escolha outro." : "Não foi possível preparar. Tente de novo.");
      return;
    }
    setAdding({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (!adding) return;
    const clean = code.replace(/\D/g, "");
    if (clean.length !== 6) return setError("O código tem 6 algarismos.");
    setBusy(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: adding.id, code: clean });
    setBusy(false);
    if (error) {
      setError("Código errado ou expirado. Use o código que o novo dispositivo mostra agora.");
      return;
    }
    toast.success("Dispositivo adicionado.");
    setAdding(null);
    setCode("");
    setName("");
    void qc.invalidateQueries({ queryKey: ["mfa"] });
  }

  async function cancel() {
    if (adding) await supabase.auth.mfa.unenroll({ factorId: adding.id });
    setAdding(null);
    setCode("");
    setError("");
  }

  async function remove(id: string, label: string) {
    if (list.length < 2) return;
    if (!window.confirm(`Retirar «${label}»? Esse dispositivo deixa de dar acesso ao painel.`)) return;
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    if (error) toast.error("Não foi possível retirar. Atualize a página e confirme o código.");
    else {
      toast.success("Dispositivo retirado.");
      void qc.invalidateQueries({ queryKey: ["mfa"] });
    }
  }

  return (
    <Panel>
      <h2 className="text-xl">Verificação em dois passos</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Dispositivos que geram o código de entrada no painel. Tenha pelo menos dois (por exemplo, o telemóvel e o gestor de palavras-passe) para
        não ficar sem acesso se perder um.
      </p>

      <ul className="mt-4 divide-y border-y text-sm">
        {list.map((f) => (
          <li key={f.id} className="flex items-center justify-between gap-3 py-2.5">
            <span>
              {f.friendly_name ?? "Dispositivo"}
              <span className="ml-2 text-xs text-muted-foreground">desde {new Date(f.created_at).toLocaleDateString("pt-PT")}</span>
            </span>
            {list.length > 1 && (
              <button type="button" className="text-sm text-destructive underline" onClick={() => remove(f.id, f.friendly_name ?? "Dispositivo")}>
                Retirar
              </button>
            )}
          </li>
        ))}
        {q.isLoading && <li className="py-2.5 text-muted-foreground">A carregar…</li>}
      </ul>
      {list.length === 1 && !adding && (
        <p className="mt-2 text-sm text-[var(--warning,#8a5a00)]">Só tem um dispositivo: se o perder, precisa do plano de recuperação.</p>
      )}

      {!adding ? (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <label className="text-sm">
            Nome do novo dispositivo
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Gestor de palavras-passe" className="mt-1 block h-10 w-64 border bg-card px-3" />
          </label>
          <Button type="button" onClick={start} disabled={busy}>
            {busy ? "A preparar…" : "Adicionar outro dispositivo"}
          </Button>
        </div>
      ) : (
        <form onSubmit={confirm} className="mt-4 grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]" noValidate>
          <img src={adding.qr} alt="Código QR para o novo dispositivo" className="h-44 w-44 bg-white p-2" />
          <div className="space-y-3 text-sm">
            <p>Leia o QR com o novo dispositivo, ou copie a chave para o gestor de palavras-passe (campo de código de uso único / TOTP):</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="break-all bg-[var(--plate)] px-2 py-1.5">{adding.secret}</code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => navigator.clipboard.writeText(adding.secret).then(() => toast.success("Chave copiada."), () => {})}
              >
                Copiar chave
              </Button>
            </div>
            <label htmlFor="mfa-new" className="block">
              Código de 6 algarismos que o novo dispositivo mostra
            </label>
            <input
              id="mfa-new"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-invalid={!!error}
              className="num h-11 w-44 border bg-background px-3 text-center text-xl tracking-[0.3em]"
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>
                {busy ? "A confirmar…" : "Confirmar dispositivo"}
              </Button>
              <Button type="button" variant="outline" onClick={cancel}>
                Cancelar
              </Button>
            </div>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </Panel>
  );
}
