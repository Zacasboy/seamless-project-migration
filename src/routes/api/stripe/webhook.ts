import { createFileRoute } from "@tanstack/react-router";

// Avisos da Stripe: é aqui que uma encomenda passa a "Paga", mesmo que o cliente feche a página.
// A assinatura é verificada com STRIPE_WEBHOOK_SECRET sobre o corpo original do pedido.
export const Route = createFileRoute("/api/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleWebhook } = await import("@/server/stripe");
        const status = await handleWebhook(
          request,
          async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin,
          async (admin, orderId) => {
            const { confirmPurchase } = await import("@/server/order-emails");
            if ((await confirmPurchase(admin, orderId)) === "failed")
              throw new Error(`Email de confirmação por enviar (${orderId})`);
          },
        );
        return new Response(null, { status });
      },
    },
  },
});
