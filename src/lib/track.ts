import { loadSupabase } from "@/integrations/supabase/lazy";
import { attribute, deviceOf, type Attribution } from "@/lib/attribution";
import { getVisitorCountry } from "@/lib/geo.functions";
import { shouldSkipTracking } from "@/lib/track-filter";

// Medição própria da loja, sem cookies nem dados pessoais: a visita tem um identificador aleatório
// que só existe em memória enquanto a página está aberta (não fica guardado no dispositivo).
// Por isso conta todos os visitantes, ao contrário do Google Analytics (só com consentimento).
// Não conta a equipa (navegadores que já entraram no painel) nem robôs e navegadores automáticos.

export type TrackEvent = "view" | "cart" | "checkout" | "order";

let session: { id: string; attr: Attribution; landed: boolean; country: Promise<string | null> } | null = null;

// O país é pedido uma vez por visita. Se o servidor demorar ou falhar, a ação é registada sem país.
function lookupCountry(): Promise<string | null> {
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), 2500));
  return Promise.race([getVisitorCountry().catch(() => null), timeout]);
}

/** UUID v4 aleatório. Os navegadores antigos não têm randomUUID, mas têm getRandomValues. */
export function randomId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(c) / 4)))).toString(16),
  );
}

function current() {
  if (session) return session;
  const id = randomId();
  session = {
    id,
    attr: attribute({ url: location.href, referrer: document.referrer || null, host: location.hostname }),
    landed: false,
    country: lookupCountry(),
  };
  return session;
}

export function track(event: TrackEvent, data: { path?: string; productId?: string | null; value?: number } = {}) {
  if (typeof window === "undefined") return;
  try {
    if (shouldSkipTracking()) return;
    const s = current();
    const landing = !s.landed && event === "view";
    if (landing) s.landed = true;
    const row = {
      path: (data.path ?? location.pathname).slice(0, 280),
      product_id: data.productId ?? null,
      referrer: landing && document.referrer ? document.referrer.slice(0, 280) : null,
      session_id: s.id,
      event,
      channel: s.attr.channel,
      source: s.attr.source,
      medium: s.attr.medium,
      campaign: s.attr.campaign,
      landing,
      device: deviceOf(window.innerWidth),
      value: typeof data.value === "number" && Number.isFinite(data.value) ? Math.round(data.value * 100) / 100 : null,
    };
    void Promise.all([s.country, loadSupabase()]).then(
      ([country, supabase]) => send(supabase, { ...row, country }, event),
      () => {},
    );
  } catch {
    /* a medição nunca pode partir a loja */
  }
}

type Client = Awaited<ReturnType<typeof loadSupabase>>;

function send(
  supabase: Client,
  row: Record<string, unknown> & { path: string; product_id: string | null; referrer: string | null },
  event: TrackEvent,
) {
  // O pedido só é enviado quando o resultado é pedido (then): sem isto nada era registado.
  const insert = (r: Record<string, unknown>) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- colunas novas fora dos tipos gerados
    (supabase.from("page_views") as any).insert(r) as PromiseLike<{ error: { message: string } | null }>;
  const isSchema = (e: { message: string } | null) => !!e && /column|schema/i.test(e.message);
  insert(row).then(
    ({ error }) => {
      if (!isSchema(error)) return;
      // Base de dados ainda sem a coluna do país: regista sem ela; sem as colunas do tráfego, só a visita.
      const { country: _c, ...noCountry } = row;
      insert(noCountry).then(({ error: e2 }) => {
        if (isSchema(e2) && event === "view")
          void supabase.from("page_views").insert({ path: row.path, product_id: row.product_id, referrer: row.referrer }).then(() => {});
      }, () => {});
    },
    () => {},
  );
}

export function trackView(path: string, productId?: string) {
  track("view", { path, productId: productId ?? null });
}
