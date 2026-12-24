import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AdminHeader } from "@/components/admin/AdminHeader";
import { OrderReturnsPanel } from "@/components/admin/OrderReturnsPanel";
import { StatusPill } from "@/components/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { checkOrderSupplierStock } from "@/lib/suppliers.functions";
import type { OrderStatus, ReturnRequestRow } from "@/integrations/supabase/types";
import { euro } from "@/lib/cart";
import { saveOrder } from "@/lib/order-admin.functions";
import { foreignCountry } from "@/lib/countries";
import {
  ORDER_STATUS,
  PAYMENT_STATUS,
  dateTime,
  orderRef,
  shippingOf,
  statusLabel,
  statusTone,
} from "@/lib/orders";
import { isReturnActive } from "@/lib/returns";

export const Route = createFileRoute("/_authenticated/admin/orders")({ component: Page });

const STATUSES = Object.keys(ORDER_STATUS) as OrderStatus[];

function useOrders() {
  return useQuery({
    queryKey: ["admin", "orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*, order_items(id,title,quantity,unit_price,size,color,product_id)")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw new Error(error.message);
      const { data: requests, error: returnsError } = await supabase
        .from("return_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (returnsError) throw new Error(returnsError.message);
      const returns = new Map<string, ReturnRequestRow[]>();
      for (const r of requests ?? [])
        returns.set(r.order_id, [...(returns.get(r.order_id) ?? []), r]);
      const ids = [...new Set((data ?? []).map((o) => o.user_id))];
      const emails = new Map<string, string>();
      if (ids.length) {
        const { data: profiles } = await supabase.from("profiles").select("id,email").in("id", ids);
        for (const p of profiles ?? []) if (p.email) emails.set(p.id, p.email);
      }
      return (data ?? []).map((o) => ({
        ...o,
        email: emails.get(o.user_id) ?? "",
        returns: returns.get(o.id) ?? [],
      }));
    },
  });
}

type Order = NonNullable<ReturnType<typeof useOrders>["data"]>[number];
const activeReturn = (o: Order) => o.returns.some((r) => isReturnActive(r.status));

function Page() {
  const orders = useOrders();
  const [filter, setFilter] = useState<OrderStatus | "all" | "returns">("pending");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: orders.data?.length ?? 0 };
    c["returns"] = (orders.data ?? []).filter(activeReturn).length;
    for (const o of orders.data ?? []) c[o.status] = (c[o.status] ?? 0) + 1;
    return c;
  }, [orders.data]);

  const list = (orders.data ?? []).filter((o) => {
    if (filter === "returns" ? !activeReturn(o) : filter !== "all" && o.status !== filter)
      return false;
    const s = q.trim().toLowerCase();
    if (!s) return true;
    const sh = shippingOf(o.shipping);
    return [orderRef(o.id), sh.name, sh.city, o.email].some((v) =>
      (v ?? "").toLowerCase().includes(s),
    );
  });

  return (
    <>
      <AdminHeader
        title="Encomendas"
        intro="Confirme o pagamento e a disponibilidade e acompanhe a entrega. Os totais foram calculados com os preços da base de dados."
      />
      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Filtrar por estado"
      >
        {(["all", ...STATUSES, "returns"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            aria-pressed={filter === s}
            className={`rounded border px-3 py-1.5 text-sm ${filter === s ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary"}`}
          >
            {s === "all" ? "Todas" : s === "returns" ? "Devoluções" : ORDER_STATUS[s].label}{" "}
            <span className="num opacity-70">{counts[s] ?? 0}</span>
          </button>
        ))}
        <input
          type="search"
          placeholder="Pesquisar referência, nome ou email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Pesquisar encomendas"
          className="ml-auto h-9 w-full rounded border bg-card px-3 text-sm sm:w-72"
        />
      </div>

      <div className="overflow-x-auto rounded border bg-card">
        {orders.isLoading ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse bg-muted" />
            ))}
          </div>
        ) : orders.isError ? (
          <p role="alert" className="p-6 text-destructive">
            Não foi possível carregar as encomendas: {(orders.error as Error).message}
          </p>
        ) : list.length === 0 ? (
          <p className="p-8 text-muted-foreground">
            {counts["all"] === 0
              ? "Ainda não há encomendas. Aparecem aqui assim que um cliente concluir uma encomenda na loja."
              : "Nenhuma encomenda com este filtro."}
          </p>
        ) : (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Referência</th>
                <th className="px-4 py-2 font-medium">Data</th>
                <th className="px-4 py-2 font-medium">Cliente</th>
                <th className="px-4 py-2 font-medium">Artigos</th>
                <th className="px-4 py-2 text-right font-medium">Total</th>
                <th className="px-4 py-2 font-medium">Pagamento</th>
                <th className="px-4 py-2 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {list.map((o) => {
                const sh = shippingOf(o.shipping);
                const qty = (o.order_items ?? []).reduce((t, i) => t + i.quantity, 0);
                return (
                  <tr
                    key={o.id}
                    className="cursor-pointer border-t hover:bg-muted/50"
                    onClick={() => setOpen(o.id)}
                  >
                    <td className="px-4 py-3">
                      <button
                        className="num font-semibold underline-offset-4 hover:underline"
                        onClick={() => setOpen(o.id)}
                      >
                        {orderRef(o.id)}
                      </button>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{dateTime(o.created_at)}</td>
                    <td className="px-4 py-3">
                      {sh.name ?? "—"}
                      <span className="block text-xs text-muted-foreground">
                        {o.email || sh.city}
                      </span>
                    </td>
                    <td className="num px-4 py-3">{qty}</td>
                    <td className="num px-4 py-3 text-right">{euro(Number(o.total))}</td>
                    <td className="px-4 py-3">
                      <StatusPill tone={PAYMENT_STATUS[o.payment_status].tone}>
                        {PAYMENT_STATUS[o.payment_status].label}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill tone={statusTone(o.status)}>{statusLabel(o.status)}</StatusPill>
                      {activeReturn(o) && (
                        <StatusPill tone="warn" className="ml-1">
                          Devolução
                        </StatusPill>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <OrderDialog
        order={orders.data?.find((o) => o.id === open) ?? null}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

const STOCK_CHECK = {
  ok: { label: "Disponível", tone: "pass" },
  sold_out: { label: "Esgotado", tone: "fail" },
  insufficient: { label: "Stock insuficiente", tone: "fail" },
  missing: { label: "Já não existe", tone: "fail" },
  choose: { label: "Sem cor ou tamanho", tone: "warn" },
  unverified: { label: "Por confirmar", tone: "warn" },
} as const;

const EMAIL_PROBLEM = {
  not_configured: "falta definir SMTP_PASSWORD na Vercel.",
  no_address: "o cliente não tem email na conta.",
  failed: "o servidor de email recusou o envio. Tente de novo.",
};

function OrderDialog({ order, onClose }: { order: Order | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  // null = por omissão: envia se o email deste estado ainda não saiu.
  const [notifyChoice, setNotify] = useState<boolean | null>(null);
  const [key, setKey] = useState("");
  if (order && key !== order.id) {
    setKey(order.id);
    setStatus(order.status);
    setNotes(order.admin_notes ?? "");
    setCarrier(order.carrier ?? "");
    setTracking(order.tracking_number ?? "");
    setTrackingUrl(order.tracking_url ?? "");
    setNotify(null);
  }
  const mailedAt =
    status === "confirmed"
      ? order?.processing_email_at
      : status === "shipped"
        ? order?.shipped_email_at
        : null;
  const notify = notifyChoice ?? !mailedAt;

  const save = useMutation({
    mutationFn: async () => {
      if (!order) return null;
      return saveOrder({
        data: {
          orderId: order.id,
          status: status as OrderStatus,
          admin_notes: notes,
          carrier,
          tracking_number: tracking,
          tracking_url: trackingUrl,
          notify,
        },
      });
    },
    onSuccess: async (r) => {
      if (r?.email === "sent") toast.success("Encomenda atualizada e email enviado ao cliente");
      else if (r && r.email !== "skipped")
        toast.warning(`Encomenda guardada, mas o email não foi enviado: ${EMAIL_PROBLEM[r.email]}`);
      else toast.success("Encomenda atualizada");
      // Só fecha com a lista atualizada; ao reabrir, o formulário lê os valores guardados.
      await qc.invalidateQueries({ queryKey: ["admin"] });
      setKey("");
      onClose();
    },
    onError: (e: Error) => toast.error(`Não foi possível guardar: ${e.message}`),
  });

  const stock = useMutation({
    mutationFn: () => checkOrderSupplierStock({ data: { orderId: order!.id } }),
    onError: (e: Error) => toast.error(e.message),
  });
  // Encomenda por confirmar: verifica logo ao abrir, sem ser preciso carregar no botão.
  const { reset: resetStock, mutate: checkStock } = stock;
  const orderId = order?.id;
  const pending = order?.status === "pending";
  useEffect(() => {
    resetStock();
    if (orderId && pending) checkStock();
  }, [orderId, pending, resetStock, checkStock]);
  const stockOf = (itemId: string) => stock.data?.items.find((i) => i.id === itemId);
  const stockIssues = (stock.data?.items ?? []).filter((i) => i.state !== "ok").length;

  const sh = order ? shippingOf(order.shipping) : {};
  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {order && (
          <>
            <DialogHeader>
              <DialogTitle className="font-display text-2xl font-medium">
                Encomenda <span className="num">{orderRef(order.id)}</span>
              </DialogTitle>
              <p className="text-sm text-muted-foreground">{dateTime(order.created_at)}</p>
            </DialogHeader>

            <ul className="divide-y border-y text-sm">
              {(order.order_items ?? []).map((i) => (
                <li key={i.id} className="flex justify-between gap-3 py-2">
                  <span>
                    {i.quantity} × {i.title}
                    {(i.size || i.color) && (
                      <span className="text-muted-foreground">
                        {" "}
                        · {[i.size, i.color].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </span>
                  <span className="num">{euro(Number(i.unit_price) * i.quantity)}</span>
                </li>
              ))}
              {Number(order.shipping_cost) > 0 && (
                <li className="flex justify-between py-2">
                  <span>Portes de envio</span>
                  <span className="num">{euro(Number(order.shipping_cost))}</span>
                </li>
              )}
              <li className="flex justify-between py-2 font-semibold">
                <span>Total</span>
                <span className="num">{euro(Number(order.total))}</span>
              </li>
            </ul>

            <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Pagamento</dt>
              <dd>
                {PAYMENT_STATUS[order.payment_status].label}
                {order.paid_at && ` em ${dateTime(order.paid_at)}`}
                {order.status === "cancelled" &&
                  (order.payment_status === "paid" ||
                    order.payment_status === "partially_refunded") && (
                    <span className="block text-destructive">
                      Encomenda cancelada mas paga. Devolva o valor no painel da Stripe.
                    </span>
                  )}
              </dd>
              {order.payment_status === "paid" && (
                <>
                  <dt className="text-muted-foreground">Confirmação</dt>
                  <dd>
                    {order.paid_email_at
                      ? `Email enviado em ${dateTime(order.paid_email_at)}`
                      : "Email de compra por enviar"}
                  </dd>
                </>
              )}
              <dt className="text-muted-foreground">Nome</dt>
              <dd>{sh.name ?? "—"}</dd>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="break-all">{order.email || "—"}</dd>
              <dt className="text-muted-foreground">Telefone</dt>
              <dd>{sh.phone ?? "—"}</dd>
              <dt className="text-muted-foreground">Morada</dt>
              <dd>
                {sh.address ?? "—"}
                <br />
                {sh.postal_code} {sh.city}
                {sh.state && ` ${sh.state}`}
                {foreignCountry(sh.country) && (
                  <strong className="block">{foreignCountry(sh.country)}</strong>
                )}
              </dd>
              {sh.nif && (
                <>
                  <dt className="text-muted-foreground">NIF</dt>
                  <dd className="num">{sh.nif}</dd>
                </>
              )}
              {order.notes && (
                <>
                  <dt className="text-muted-foreground">Notas do cliente</dt>
                  <dd className="whitespace-pre-wrap">{order.notes}</dd>
                </>
              )}
            </dl>

            {order.returns.map((r) => (
              <OrderReturnsPanel key={`${r.id}-${r.updated_at}`} request={r} order={order} />
            ))}

            <div className="border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-muted-foreground">
                  Antes de confirmar, verifique se o fornecedor ainda tem os artigos.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => stock.mutate()}
                  disabled={stock.isPending}
                >
                  {stock.isPending ? "A verificar…" : "Verificar stock no fornecedor"}
                </Button>
              </div>
              {stock.data && (
                <div role="status" className="mt-3 space-y-1">
                  <ul className="space-y-1">
                    {(order.order_items ?? []).map((i) => {
                      const c = stockOf(i.id);
                      if (!c) return null;
                      return (
                        <li key={i.id} className="flex justify-between gap-3">
                          <span>{[i.title, i.color, i.size].filter(Boolean).join(" · ")}</span>
                          <StatusPill tone={STOCK_CHECK[c.state].tone}>
                            {c.state === "insufficient"
                              ? `Só ${c.available} de ${i.quantity}`
                              : STOCK_CHECK[c.state].label}
                          </StatusPill>
                        </li>
                      );
                    })}
                  </ul>
                  {stockIssues > 0 ? (
                    <p className="text-destructive">
                      Não confirme a encomenda sem resolver{" "}
                      {stockIssues === 1 ? "este artigo" : "estes artigos"} ou falar com o cliente.
                    </p>
                  ) : (
                    <p className="text-success">Todos os artigos estão disponíveis.</p>
                  )}
                  <p className="text-muted-foreground">
                    Verificado em {dateTime(stock.data.checkedAt)}
                  </p>
                </div>
              )}
            </div>

            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
              }}
            >
              <div>
                <Label htmlFor="o-status">Estado</Label>
                <select
                  id="o-status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setNotify(null);
                  }}
                  className="mt-1 h-10 w-full rounded border bg-card px-3 text-sm"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {ORDER_STATUS[s].label}
                    </option>
                  ))}
                </select>
              </div>
              {["confirmed", "shipped", "delivered"].includes(status) && (
                <fieldset className="space-y-3 border p-3">
                  <legend className="px-1 text-sm text-muted-foreground">Envio</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="o-carrier">Transportadora (distribuidor)</Label>
                      <Input
                        id="o-carrier"
                        list="o-carriers"
                        maxLength={60}
                        value={carrier}
                        onChange={(e) => setCarrier(e.target.value)}
                        placeholder="CTT"
                        className="mt-1"
                      />
                      <datalist id="o-carriers">
                        {["CTT", "CTT Expresso", "DPD", "GLS", "DHL", "UPS", "Cainiao"].map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <Label htmlFor="o-tracking">Número de seguimento</Label>
                      <Input
                        id="o-tracking"
                        maxLength={60}
                        value={tracking}
                        onChange={(e) => setTracking(e.target.value)}
                        className="num mt-1"
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="o-tracking-url">Ligação de seguimento (opcional)</Label>
                    <Input
                      id="o-tracking-url"
                      type="url"
                      maxLength={500}
                      value={trackingUrl}
                      onChange={(e) => setTrackingUrl(e.target.value)}
                      placeholder="https://…"
                      className="mt-1"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      Sem ligação, o cliente segue o número no 17TRACK.
                    </p>
                  </div>
                </fieldset>
              )}
              {(status === "confirmed" || status === "shipped") && (
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={notify}
                    onChange={(e) => setNotify(e.target.checked)}
                    className="mt-1"
                  />
                  <span>
                    {mailedAt
                      ? `Enviar o email outra vez (enviado em ${dateTime(mailedAt)})`
                      : status === "confirmed"
                        ? "Enviar ao cliente o email de processamento"
                        : "Enviar email ao cliente a avisar do envio"}
                  </span>
                </label>
              )}
              <div>
                <Label htmlFor="o-notes">Notas internas</Label>
                <Textarea
                  id="o-notes"
                  maxLength={2000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Pagamento combinado, contactos com o cliente…"
                  className="mt-1"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Fechar
                </Button>
                <Button type="submit" disabled={save.isPending}>
                  {save.isPending ? "A guardar…" : "Guardar alterações"}
                </Button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
