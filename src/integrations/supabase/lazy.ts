import type { supabase } from "./client";

type Client = typeof supabase;

/**
 * Cliente do Supabase para o que acontece em todas as páginas da loja (sessão e medição): só é
 * descarregado depois de a página aparecer, em vez de atrasar a primeira imagem.
 */
export const loadSupabase = (): Promise<Client> => import("./client").then((m) => m.supabase);

/** Para efeitos do React: corre start com o cliente e devolve a limpeza, mesmo que ainda não tenha chegado. */
export function withSupabase(start: (client: Client) => () => void) {
  let stop: (() => void) | undefined;
  let gone = false;
  loadSupabase().then(
    (client) => {
      if (!gone) stop = start(client);
    },
    // Sem rede: a página continua a funcionar, como visitante.
    () => {},
  );
  return () => {
    gone = true;
    stop?.();
  };
}
