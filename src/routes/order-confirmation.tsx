import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { orderPayment, payOrder } from "@/lib/payments.functions";
import { StoreLayout } from "@/components/StoreLayout";
import { Button } from "@/components/ui/button";
import { SITE, isPending } from "@/lib/site";
import { seo } from "@/lib/site";

export const Route = createFileRoute("/order-confirmation")({
  validateSearch: (s: Record<string, unknown>): { encomenda?: string | undefined } =>
    typeof s["encomenda"] === "string" && /^[0-9a-f-]{36}$/.test(s["encomenda"])
      ? { encomenda: s["encomenda"] }
      : {},
  head: () =>
    seo({
      title: "Obrigado",
      description: "A sua encomenda Pallessiani foi recebida.",
      noindex: true,
    }),
  component: ThankYou,
});

const COPY = {
  offline: {
    eyebrow: "Encomenda recebida",
    title: "Obrigado.",
    text: "Recebemos o seu pedido. Vamos confirmar a disponibilidade dos artigos e contactá-lo para combinar o pagamento e a entrega.",
  },
  paid: {
    eyebrow: "Pagamento recebido",
    title: "Obrigado.",
    text: "O pagamento foi confirmado. Vamos preparar a sua encomenda e avisamos quando for enviada.",
  },
  processing: {
    eyebrow: "A aguardar pagamento",
    title: "Quase pronto.",
    text: "A encomenda está registada. Se escolheu Multibanco, pague com a referência indicada pela Stripe. Confirmamos assim que o pagamento chegar.",
  },
  unpaid: {
    eyebrow: "Encomenda por pagar",
    title: "Falta o pagamento.",
    text: "A encomenda está registada, mas ainda não foi paga. Pode concluir o pagamento agora.",
  },
  failed: {
    eyebrow: "Pagamento não concluído",
    title: "O pagamento falhou.",
    text: "Não foi cobrado nenhum valor. Pode tentar de novo com o mesmo ou outro método.",
  },
  refunded: {
    eyebrow: "Encomenda reembolsada",
    title: "Reembolso feito.",
    text: "O valor foi devolvido para o método de pagamento usado.",
  },
  cancelled: {
    eyebrow: "Encomenda cancelada",
    title: "Encomenda cancelada.",
    text: "Esta encomenda foi cancelada. Se tiver dúvidas, contacte-nos.",
  },
};

function ThankYou() {
  const { encomenda } = Route.useSearch();
  const email = SITE.company.email;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const payment = useQuery({
    queryKey: ["order-payment", encomenda],
    queryFn: () => orderPayment({ data: { orderId: encomenda! } }),
    enabled: !!encomenda,
    retry: false,
  });
  const p = payment.data;
  const state: keyof typeof COPY = !p
    ? "offline"
    : p.cancelled
      ? "cancelled"
      : p.status === "partially_refunded"
        ? "paid"
        : p.status !== "unpaid" || p.online
          ? p.status
          : "offline";
  const copy = COPY[state];
  const payable = !!p?.online && (state === "unpaid" || state === "failed");

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const r = await payOrder({ data: { orderId: encomenda! } });
      if (r.url) {
        window.location.assign(r.url);
        return;
      }
      await payment.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível abrir o pagamento.");
    }
    setBusy(false);
  }

  if (encomenda && payment.isLoading)
    return (
      <StoreLayout>
        <p className="p-24 text-center text-muted-foreground" aria-busy="true">
          A verificar a encomenda…
        </p>
      </StoreLayout>
    );

  return (
    <StoreLayout>
      <section className="mx-auto max-w-2xl px-6 py-24 text-center">
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1 className="mt-4 text-5xl md:text-6xl">{copy.title}</h1>
        <p className="mt-6 text-lg text-muted-foreground">{copy.text}</p>
        {encomenda && (
          <p className="mt-6 text-sm">
            Referência:{" "}
            <span className="num font-medium">{encomenda.slice(0, 8).toUpperCase()}</span>
          </p>
        )}
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          {payable && (
            <Button onClick={pay} disabled={busy}>
              {busy ? "A abrir o pagamento…" : "Pagar agora"}
            </Button>
          )}
          <Button asChild variant={payable ? "outline" : "default"}>
            <Link to="/account">Ver as minhas encomendas</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/shop">Continuar a ver</Link>
          </Button>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        {!isPending(email) && (
          <p className="mt-10 text-sm text-muted-foreground">
            Alguma dúvida? Escreva para {email}.
          </p>
        )}
      </section>
    </StoreLayout>
  );
}
