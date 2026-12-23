import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { StatusPill } from "@/components/StatusPill";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ReturnRequestRow, ReturnStatus } from "@/integrations/supabase/types";
import { dateTime } from "@/lib/orders";
import {
  RETURN_KIND,
  RETURN_STATUS,
  isReturnActive,
  isVideoPath,
  refundLabel,
  refundValue,
  returnItems,
  withdrawalDeadline,
} from "@/lib/returns";
import { returnEvidence, saveReturn } from "@/lib/returns.functions";

const STATUSES = Object.keys(RETURN_STATUS) as ReturnStatus[];
const EMAIL_PROBLEM = {
  not_configured: "falta definir SMTP_PASSWORD na Vercel.",
  no_address: "o cliente não tem email na conta.",
  failed: "o servidor de email recusou o envio.",
};

/** Pedido de devolução dentro da encomenda, no painel. */
export function OrderReturnsPanel({
  request: r,
  order,
}: {
  request: ReturnRequestRow;
  order: { status: string; shipping_cost: number; order_items: { quantity: number }[] };
}) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<ReturnStatus>(r.status);
  const [reply, setReply] = useState(r.reply ?? "");
  const [notify, setNotify] = useState(true);
  const items = returnItems(r.items);
  const withdrawal = r.kind === "withdrawal";
  const sent = order.status === "shipped" || order.status === "delivered";

  const evidence = useQuery({
    queryKey: ["return-evidence", r.id],
    queryFn: () => returnEvidence({ data: { id: r.id } }),
    enabled: r.evidence.length > 0,
    staleTime: 50 * 60_000,
  });
  const save = useMutation({
    mutationFn: () => saveReturn({ data: { id: r.id, status, reply, notify } }),
    onSuccess: async ({ email }) => {
      if (email === "sent") toast.success("Pedido atualizado e email enviado ao cliente");
      else if (email === "skipped") toast.success("Pedido atualizado");
      else toast.warning(`Pedido guardado, mas o email não foi enviado: ${EMAIL_PROBLEM[email]}`);
      await qc.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e: Error) => toast.error(`Não foi possível guardar: ${e.message}`),
  });

  return (
    <section className="space-y-3 border p-3 text-sm" aria-label={RETURN_KIND[r.kind]}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{RETURN_KIND[r.kind]}</h3>
        <StatusPill tone={RETURN_STATUS[r.status].tone}>{RETURN_STATUS[r.status].label}</StatusPill>
      </div>
      <p className="text-muted-foreground">
        Pedido por {r.customer_name} em {dateTime(r.created_at)}
      </p>
      <ul>
        {items.map((i) => (
          <li key={i.order_item_id}>
            {i.quantity} × {[i.title, i.size, i.color].filter(Boolean).join(" · ")}
          </li>
        ))}
      </ul>
      {r.description && <p className="whitespace-pre-wrap">{r.description}</p>}
      {isReturnActive(r.status) && (
        <p>
          {withdrawal ? "A devolver" : "Se devolver o dinheiro"}:{" "}
          <b>{refundLabel(refundValue(items, order))}</b>
          {withdrawal
            ? `, até ${dateTime(withdrawalDeadline(r.created_at).toISOString())}. Pode esperar pelos artigos ou pela prova de envio.`
            : "."}{" "}
          O reembolso é feito no painel da Stripe.
        </p>
      )}
      {withdrawal && !sent && isReturnActive(r.status) && (
        <p className="text-destructive">
          O cliente desistiu antes do envio. Não compre estes artigos ao fornecedor.
        </p>
      )}
      {!r.receipt_email_at && (
        <p className="text-destructive">
          O email de confirmação do pedido não saiu. Confirme ao cliente por email que o recebeu.
        </p>
      )}
      {r.no_video && !r.evidence.some(isVideoPath) && (
        <p>
          <StatusPill tone="warn">Sem vídeo da abertura</StatusPill>
        </p>
      )}
      {r.evidence.length > 0 &&
        (evidence.isError ? (
          <p role="alert" className="text-destructive">
            Não foi possível abrir os ficheiros. Feche e volte a abrir a encomenda.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {(evidence.data ?? []).map((e, n) => (
              <li key={e.path}>
                {isVideoPath(e.path) ? (
                  <video src={e.url} controls preload="metadata" className="max-h-64 w-full" />
                ) : (
                  <img
                    src={e.url}
                    alt={`Fotografia ${n + 1} do cliente`}
                    className="max-h-64 w-full object-contain"
                  />
                )}
                <a
                  href={e.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4"
                >
                  Abrir ficheiro
                </a>
              </li>
            ))}
          </ul>
        ))}
      <div>
        <Label htmlFor={`ret-${r.id}`}>Estado da devolução</Label>
        <select
          id={`ret-${r.id}`}
          value={status}
          onChange={(e) => setStatus(e.target.value as ReturnStatus)}
          className="mt-1 h-10 w-full rounded border bg-card px-3 text-sm"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {RETURN_STATUS[s].label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor={`ret-reply-${r.id}`}>Resposta ao cliente</Label>
        <Textarea
          id={`ret-reply-${r.id}`}
          maxLength={2000}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          className="mt-1"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          Avisar o cliente por email
        </label>
        <Button type="button" size="sm" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "A guardar…" : "Guardar devolução"}
        </Button>
      </div>
    </section>
  );
}
