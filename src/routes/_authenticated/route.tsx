import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { loadSupabase } from "@/integrations/supabase/lazy";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    // Este ficheiro segue com todas as páginas da loja: o cliente só é descarregado ao entrar no painel.
    const supabase = await loadSupabase();
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: () => <Outlet />,
});
