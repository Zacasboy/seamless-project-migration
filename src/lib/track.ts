import { supabase } from "@/integrations/supabase/client";
import { attribute, deviceOf, type Attribution } from "@/lib/attribution";

// Medição própria da loja, sem cookies nem dados pessoais: a visita tem um identificador aleatório
// que só existe em memória enquanto a página está aberta (não fica guardado no dispositivo).
// Por isso conta todos os visitantes, ao contrário do Google Analytics (só com consentimento).

export type TrackEvent = "view" | "cart" | "checkout" | "order";

let session: { id: string; attr: Attribution; landed: boolean } | null = null;

function current() {
  if (session) return session;
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
          (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16),
        );
  session = {
    id,
    attr: attribute({ url: location.href, referrer: document.referrer || null, host: location.hostname }),
    landed: false,
  };
  return session;
}

export function track(event: TrackEvent, data: { path?: string; productId?: string | null; value?: number } = {}) {
  if (typeof window === "undefined") return;
  try {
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
    // O pedido só é enviado quando o resultado é pedido (then): sem isto nada era registado.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- colunas novas fora dos tipos gerados
    (supabase.from("page_views") as any).insert(row).then(
      ({ error }: { error: { message: string } | null }) => {
        // Base de dados ainda sem as colunas novas: regista pelo menos a visita.
        if (error && /column|schema/i.test(error.message) && event === "view")
          void supabase.from("page_views").insert({ path: row.path, product_id: row.product_id, referrer: row.referrer }).then(() => {});
      },
      () => {},
    );
  } catch {
    /* a medição nunca pode partir a loja */
  }
}

export function trackView(path: string, productId?: string) {
  track("view", { path, productId: productId ?? null });
}
