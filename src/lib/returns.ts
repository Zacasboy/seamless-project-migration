import { z } from "zod";
import type { Json, ReturnKind, ReturnStatus } from "@/integrations/supabase/types";
import { euro } from "@/lib/cart";
import { orderRef } from "@/lib/orders";
import { SITE, companyLine } from "@/lib/site";

// Devoluções pedidas dentro da encomenda: regras, validação e textos dos emails.
// Desistir (DL 24/2014) não pede motivo nem provas. O vídeo só se pede para defeito ou artigo errado
// e, quando o cliente não o tem, o pedido segue na mesma, assinalado no painel.

export const RETURN_KIND: Record<ReturnKind, string> = {
  withdrawal: "Desistência da compra",
  defective: "Artigo com defeito",
  wrong_item: "Artigo errado",
};

export const RETURN_STATUS: Record<ReturnStatus, { label: string; tone: string }> = {
  open: { label: "Pedido recebido", tone: "warn" },
  accepted: { label: "Aceite, a aguardar artigo", tone: "info" },
  received: { label: "Artigo recebido", tone: "info" },
  refunded: { label: "Reembolsado", tone: "pass" },
  replaced: { label: "Substituído", tone: "pass" },
  rejected: { label: "Recusado", tone: "none" },
};

export const isReturnActive = (s: ReturnStatus) =>
  s === "open" || s === "accepted" || s === "received";

export const EVIDENCE_BUCKET = "return-evidence";
export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
/** Extensão de cada formato aceite. */
export const EVIDENCE_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/3gpp": "3gp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};
const EXTENSION_TYPE: Record<string, string> = {
  ...Object.fromEntries(Object.entries(EVIDENCE_TYPES).map(([type, ext]) => [ext, type])),
  jpeg: "image/jpeg",
};

/** Formato do ficheiro; alguns telemóveis não o indicam e só há a extensão. */
export const fileType = (f: { name: string; type: string }) =>
  EVIDENCE_TYPES[f.type]
    ? f.type
    : (EXTENSION_TYPE[f.name.split(".").pop()?.toLowerCase() ?? ""] ?? "");

export const isVideoPath = (path: string) => /\.(mp4|mov|webm|3gp)$/.test(path);

const DAY = 24 * 60 * 60_000;
export const WITHDRAWAL_DAYS = 14;
/** Margem depois do 14.º dia, porque o prazo que acaba num fim de semana ou feriado passa para o dia útil seguinte. */
const GRACE_DAYS = 3;

export const withdrawalDeadline = (deliveredAt: string) =>
  new Date(Date.parse(deliveredAt) + WITHDRAWAL_DAYS * DAY);

type ReturnableOrder = { status: string; payment_status: string; delivered_at: string | null };

/** Que pedidos aceita esta encomenda, neste momento. */
export function returnOptions(o: ReturnableOrder, now = Date.now()) {
  const sent = o.status === "shipped" || o.status === "delivered";
  const paid = o.payment_status === "paid" || o.payment_status === "partially_refunded";
  // Sem pagamento online o estado do pagamento não muda: conta o envio.
  const bought = o.status !== "cancelled" && o.payment_status !== "refunded" && (paid || sent);
  return {
    withdrawal:
      bought &&
      (!o.delivered_at || now < withdrawalDeadline(o.delivered_at).getTime() + GRACE_DAYS * DAY),
    problem: bought && sent,
  };
}

export type ReturnItem = {
  order_item_id: string;
  title: string;
  size: string | null;
  color: string | null;
  quantity: number;
  unit_price: number;
};

export const returnItems = (v: Json): ReturnItem[] =>
  Array.isArray(v) ? (v as unknown as ReturnItem[]) : [];

/** Unidades de cada artigo ainda sem pedido. Um pedido recusado liberta as suas. */
export function remainingUnits(
  items: { id: string; quantity: number }[],
  requests: { status: ReturnStatus; items: Json }[],
): Record<string, number> {
  const left = Object.fromEntries(items.map((i) => [i.id, i.quantity]));
  for (const r of requests) {
    // Um artigo substituído pode voltar a ter problemas.
    if (r.status === "rejected" || r.status === "replaced") continue;
    for (const i of returnItems(r.items))
      left[i.order_item_id] = Math.max(0, (left[i.order_item_id] ?? 0) - i.quantity);
  }
  return left;
}

/** Valor a devolver: os artigos e, se forem todos os da encomenda, também os portes. */
export function refundValue(
  items: ReturnItem[],
  order: { shipping_cost: number; order_items: { quantity: number }[] },
) {
  const units = (l: { quantity: number }[]) => l.reduce((t, i) => t + i.quantity, 0);
  const goods = items.reduce((t, i) => t + Number(i.unit_price) * i.quantity, 0);
  const whole = units(items) >= units(order.order_items);
  return {
    value: Math.round((goods + (whole ? Number(order.shipping_cost) : 0)) * 100) / 100,
    withShipping: whole && Number(order.shipping_cost) > 0,
  };
}

export const uploadSchema = z.object({
  orderId: z.string().uuid(),
  files: z
    .array(
      z.object({
        type: z
          .string()
          .refine((t) => !!EVIDENCE_TYPES[t], "Use vídeos MP4 ou MOV, ou fotografias."),
        size: z.number().int().min(1).max(MAX_FILE_BYTES, "Cada ficheiro pode ter até 50 MB."),
      }),
    )
    .min(1)
    .max(MAX_FILES, `Pode juntar até ${MAX_FILES} ficheiros.`),
});

export const returnSchema = z
  .object({
    id: z.string().uuid(),
    orderId: z.string().uuid(),
    kind: z.enum(["withdrawal", "defective", "wrong_item"]),
    name: z.string().trim().min(2, "Indique o seu nome.").max(120, "Nome demasiado longo."),
    items: z
      .array(z.object({ id: z.string().uuid(), quantity: z.number().int().min(1).max(100) }))
      .min(1, "Escolha pelo menos um artigo.")
      .max(20)
      .refine((l) => new Set(l.map((i) => i.id)).size === l.length, "Artigo repetido."),
    description: z.string().trim().max(2000, "Descrição demasiado longa.").default(""),
    evidence: z.array(z.string().max(200)).max(MAX_FILES).default([]),
    noVideo: z.boolean().default(false),
  })
  .superRefine((r, ctx) => {
    if (r.kind === "withdrawal") return;
    if (r.description.length < 10)
      ctx.addIssue({
        code: "custom",
        path: ["description"],
        message: "Descreva o problema em poucas palavras.",
      });
    if (!r.noVideo && !r.evidence.some(isVideoPath))
      ctx.addIssue({
        code: "custom",
        path: ["evidence"],
        message: "Junte o vídeo da abertura ou indique que não o tem.",
      });
  });

export type ReturnInput = z.output<typeof returnSchema>;

export const returnUpdateSchema = z
  .object({
    id: z.string().uuid(),
    status: z.enum(["open", "accepted", "received", "refunded", "replaced", "rejected"]),
    reply: z
      .string()
      .trim()
      .max(2000, "Resposta demasiado longa.")
      .transform((v) => v || null),
    notify: z.boolean(),
  })
  .refine((r) => r.status !== "rejected" || !!r.reply, {
    path: ["reply"],
    message: "Explique ao cliente porque recusa o pedido.",
  });

export type ReturnUpdate = z.output<typeof returnUpdateSchema>;

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

function layout(lines: string[]) {
  return {
    text: [...lines, SITE.name].join("\n\n"),
    html: `<!doctype html>
<html lang="pt"><head><meta charset="utf-8"></head>
<body style="margin:0;background:#f5f4f1;padding:24px 12px;font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#1c1c1a">
<div style="max-width:560px;margin:0 auto;background:#ffffff;padding:32px 24px">
<p style="margin:0 0 28px;font-size:22px;letter-spacing:1px">${escape(SITE.name)}</p>
${lines.map((l) => `<p style="margin:0 0 16px">${escape(l).replace(/\n/g, "<br>")}</p>`).join("\n")}
</div></body></html>`,
  };
}

/** Data e hora de Portugal: o servidor trabalha em UTC. */
const lisbon = (iso: string) =>
  new Intl.DateTimeFormat("pt-PT", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Lisbon",
  }).format(new Date(iso));

const itemLine = (i: ReturnItem) => {
  const detail = [i.size, i.color].filter(Boolean).join(", ");
  return `- ${i.quantity} × ${i.title}${detail ? ` (${detail})` : ""}`;
};

export type ReturnMail = {
  id: string;
  order_id: string;
  kind: ReturnKind;
  customer_name: string;
  items: ReturnItem[];
  description: string | null;
  created_at: string;
};

/** Aviso de receção ao cliente, com o conteúdo do pedido, a data e a hora. */
export function receiptEmail(r: ReturnMail, order: { status: string }, siteUrl: string) {
  const ref = orderRef(r.order_id);
  const withdrawal = r.kind === "withdrawal";
  const sent = order.status === "shipped" || order.status === "delivered";
  const address = `${SITE.company.legalName}, ${companyLine()}`;
  const next = withdrawal
    ? [
        sent
          ? `Envie os artigos no prazo de 14 dias para:\n${address}\nO envio da devolução é pago por si. Guarde o comprovativo.`
          : `Os artigos ainda não foram enviados e vamos tentar cancelar o envio. Se mesmo assim os receber, envie-os no prazo de 14 dias para:\n${address}`,
        "Devolvemos o dinheiro no prazo de 14 dias a contar deste pedido, pelo mesmo método de pagamento. Podemos esperar até recebermos os artigos ou a prova de que os enviou.",
      ]
    : [
        "Vamos analisar o pedido e responder com os próximos passos. Não envie o artigo antes disso. Não paga o envio da devolução.",
      ];
  return {
    subject: withdrawal
      ? `Recebemos a sua desistência da encomenda ${ref}`
      : `Recebemos o seu pedido sobre a encomenda ${ref}`,
    ...layout([
      `Olá ${r.customer_name.split(/\s+/)[0]},`,
      withdrawal
        ? `Confirmamos que recebemos a sua desistência em ${lisbon(r.created_at)}.`
        : `Confirmamos que recebemos o seu pedido em ${lisbon(r.created_at)}.`,
      `Pedido: ${RETURN_KIND[r.kind]}\nEncomenda: ${ref}\nNome: ${r.customer_name}\nArtigos:\n${r.items.map(itemLine).join("\n")}`,
      ...(r.description ? [`A sua descrição:\n${r.description}`] : []),
      ...next,
      `Acompanhe o pedido na sua conta: ${siteUrl}/account`,
      `Alguma dúvida? Responda a este email ou escreva para ${SITE.company.email}.`,
    ]),
  };
}

/** Aviso à loja de que há um pedido novo. */
export function shopNoticeEmail(r: ReturnMail, siteUrl: string) {
  const ref = orderRef(r.order_id);
  return {
    subject: `Devolução: ${RETURN_KIND[r.kind].toLowerCase()} na encomenda ${ref}`,
    ...layout([
      `${r.customer_name} fez um pedido na encomenda ${ref}: ${RETURN_KIND[r.kind].toLowerCase()}.`,
      r.items.map(itemLine).join("\n"),
      ...(r.description ? [r.description] : []),
      `Ver no painel: ${siteUrl}/admin/orders`,
    ]),
  };
}

/** Resposta da loja ao cliente quando o estado muda. */
export function returnUpdateEmail(
  r: { order_id: string; customer_name: string; status: ReturnStatus; reply: string | null },
  siteUrl: string,
) {
  const ref = orderRef(r.order_id);
  return {
    subject: `Devolução da encomenda ${ref}: ${RETURN_STATUS[r.status].label.toLowerCase()}`,
    ...layout([
      `Olá ${r.customer_name.split(/\s+/)[0]},`,
      `O seu pedido de devolução da encomenda ${ref} está agora como «${RETURN_STATUS[r.status].label}».`,
      ...(r.reply ? [r.reply] : []),
      `Acompanhe o pedido na sua conta: ${siteUrl}/account`,
      `Alguma dúvida? Responda a este email ou escreva para ${SITE.company.email}.`,
    ]),
  };
}

export const refundLabel = (r: { value: number; withShipping: boolean }) =>
  `${euro(r.value)}${r.withShipping ? ", com os portes" : ""}`;
