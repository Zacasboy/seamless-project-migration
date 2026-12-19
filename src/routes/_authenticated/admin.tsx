import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { supabase } from "@/integrations/supabase/client";
import { useChecks } from "@/lib/admin-data";
import { useCallback, useEffect, type ReactNode } from "react";
import { MfaGate, readMfa } from "@/components/admin/MfaGate";
import { useIdleLogout } from "@/lib/idle";
import { markTeamBrowser } from "@/lib/track-filter";
import { GlassMobileNav, GlassSidebar, useSidebarState } from "@/components/admin/glass/GlassSidebar";
import { GlassSkeleton, PageTransition } from "@/components/admin/glass/Glass";
import type { NavItem } from "@/components/admin/glass/nav";

// Sessão do painel termina após 30 minutos sem atividade (aviso no último minuto).
const IDLE_MINUTES = 30;

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [{ title: "Painel — Pallessiani" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminLayout,
});

function useAccess() {
  return useQuery({
    queryKey: ["access"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return { admin: false, email: "", mfa: null };
      const { data: admin } = await supabase.rpc("has_role", {
        _user_id: u.user.id,
        _role: "admin",
      });
      // Quem entra como administrador deixa de contar no Tráfego, neste navegador.
      if (admin) markTeamBrowser();
      return { admin: !!admin, email: u.user.email ?? "", mfa: admin ? await readMfa() : null };
    },
  });
}

// Tema de vidro do painel. A classe fica também em <html> enquanto o painel está
// aberto, para que diálogos e menus (portais) herdem os mesmos tokens.
function GlassRoot({ children }: { children: ReactNode }) {
  useEffect(() => {
    const el = document.documentElement;
    el.classList.add("admin-glass", "dark");
    return () => el.classList.remove("admin-glass", "dark");
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <div className="admin-glass relative min-h-screen">
        <div className="admin-ambient" aria-hidden />
        <div className="relative z-[1]">{children}</div>
      </div>
    </MotionConfig>
  );
}

function AdminLayout() {
  return (
    <GlassRoot>
      <AdminGate />
    </GlassRoot>
  );
}

function AdminGate() {
  const access = useAccess();
  const qc = useQueryClient();
  const nav = useNavigate();

  const signOut = useCallback(
    async (reason?: "inatividade") => {
      await qc.cancelQueries();
      qc.clear();
      await supabase.auth.signOut();
      await nav({ to: "/auth", replace: true, search: (reason ? { motivo: reason } : {}) as never });
    },
    [qc, nav],
  );

  if (access.isLoading)
    return (
      <div className="flex min-h-screen gap-3 p-3" aria-busy="true" aria-label="A verificar acesso">
        <GlassSkeleton className="hidden h-[calc(100vh-1.5rem)] w-[264px] rounded-[28px] md:block" />
        <div className="flex flex-1 flex-col gap-4 p-4 md:p-8">
          <GlassSkeleton className="h-10 w-72" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <GlassSkeleton key={i} className="h-28" />
            ))}
          </div>
          <GlassSkeleton className="h-64" />
          <p className="sr-only">A verificar acesso…</p>
        </div>
      </div>
    );
  if (access.isError)
    return (
      <p role="alert" className="p-10 text-center text-destructive">
        Não foi possível verificar o acesso. Atualize a página.
      </p>
    );
  const a = access.data!;
  if (!a.admin) return <NoAccess email={a.email} onSignOut={() => void signOut()} />;
  // Verificação em dois passos obrigatória: configurar na primeira vez, confirmar em cada sessão.
  if (a.mfa && a.mfa.aal !== "aal2")
    return (
      <MfaGate
        state={a.mfa}
        email={a.email}
        onSignOut={() => void signOut()}
        onDone={async () => {
          await supabase.auth.refreshSession();
          await qc.invalidateQueries();
        }}
      />
    );
  return <Shell email={a.email} onSignOut={() => void signOut()} onIdle={() => void signOut("inatividade")} />;
}

function Shell({ email, onSignOut, onIdle }: { email: string; onSignOut: () => void; onIdle: () => void }) {
  const { failed, snap, mig } = useChecks();
  const idle = useIdleLogout({ minutes: IDLE_MINUTES, warnSeconds: 60, onTimeout: onIdle });
  const pending = snap.data?.orders.filter((o) => o.status === "pending").length ?? 0;
  const badge = (b?: NavItem["badge"]) => (b === "checks" ? failed : b === "orders" ? pending : 0);
  const { collapsed, toggle } = useSidebarState();
  // A animação de entrada segue a página que o <Outlet> mostra (state.matches), não o
  // destino pendente (location): com location.pathname a página antiga voltava a montar
  // e a animar antes de a nova aparecer, e cada mudança de secção parecia carregar duas
  // vezes. Com matches, a chave muda no mesmo render que o Outlet: uma montagem só.
  const path = useRouterState({ select: (st) => st.matches.at(-1)?.pathname ?? "" });

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <GlassSidebar email={email} onSignOut={onSignOut} badge={badge} collapsed={collapsed} onToggle={toggle} />
      <GlassMobileNav email={email} onSignOut={onSignOut} badge={badge} />
      <main className="min-w-0 flex-1 px-4 pb-28 pt-6 md:px-10 md:pb-16 md:pt-10">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-8">
          {mig.data && !mig.data.applied && (
            <div
              role="status"
              className="notice-warn glass flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] px-4 py-3 text-sm"
            >
              <span>
                <b>A base de dados ainda não tem a atualização de 16/11.</b> Encomendas online,
                Business Intelligence e alguns campos dos formulários ficam indisponíveis até ser aplicada.
              </span>
              <Link to="/admin/definicoes" className="font-semibold underline underline-offset-4">
                Ver detalhes
              </Link>
            </div>
          )}
          <PageTransition id={path}>
            <Outlet />
          </PageTransition>
        </div>
      </main>
      {idle.left !== null && (
        <div role="alertdialog" aria-labelledby="idle-t" aria-describedby="idle-d" className="glass-strong fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-[calc(var(--radius)+6px)] p-5 md:bottom-6">
          <p id="idle-t" className="font-medium">A sessão vai terminar</p>
          <p id="idle-d" className="mt-1 text-sm text-muted-foreground">
            Por segurança, o painel fecha após {IDLE_MINUTES} minutos sem atividade. Faltam <span className="num">{idle.left}</span> s.
          </p>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={idle.keep} autoFocus className="rounded-lg bg-foreground px-3.5 py-2 text-sm text-background">
              Continuar
            </button>
            <button type="button" onClick={onSignOut} className="rounded-lg border px-3.5 py-2 text-sm">
              Terminar sessão
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function NoAccess({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="glass-strong max-w-md rounded-[28px] p-8 text-center">
        <p className="eyebrow">Painel Pallessiani</p>
        <h1 className="mt-3 text-4xl">Sem acesso ao painel</h1>
        <p className="mt-3 text-muted-foreground">
          A conta {email} não tem permissões de administração. Se precisa de acesso, peça ao
          proprietário da loja.
        </p>
        <div className="mt-6 flex justify-center gap-4 text-sm">
          <Link to="/conta" className="underline underline-offset-4">
            A minha conta
          </Link>
          <Link to="/" className="underline underline-offset-4">
            Voltar à loja
          </Link>
          <button onClick={onSignOut} className="underline underline-offset-4">
            Sair
          </button>
        </div>
      </div>
    </div>
  );
}
