import { euro } from "@/lib/cart";
import { PAYMENT_STATUS, orderRef } from "@/lib/orders";
import { DELIVERY_MAX_DAYS } from "@/lib/shipping";
import { SITE, companyLine } from "@/lib/site";
import { trackingLink } from "@/lib/tracking";
import type { PaymentStatus } from "@/integrations/supabase/types";

// Textos dos emails ao cliente, em texto simples e HTML:
// 1. compra confirmada (após o pagamento): só artigos e dados do cliente;
// 2. em processamento: número da encomenda, valores, entrega e condições da compra;
// 3. enviada: transportadora e seguimento.

export type EmailOrder = {
  id: string;
  created_at: string;
  total: number;
  shipping_cost: number;
  payment_status: PaymentStatus;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  customer: { name: string; email: string; phone: string; address: string; nif: string };
  items: {
    title: string;
    quantity: number;
    unit_price: number;
    size: string | null;
    color: string | null;
  }[];
};

type Block =
  | { kind: "p" | "small" | "heading"; text: string }
  | { kind: "facts"; rows: [string, string][] }
  | { kind: "list"; items: string[] }
  | { kind: "button"; label: string; href: string };

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

const GREY = "color:#6b6963;font-size:14px";

function blockHtml(b: Block): string {
  switch (b.kind) {
    case "p":
      return `<p style="margin:0 0 16px">${escape(b.text)}</p>`;
    case "small":
      return `<p style="margin:0 0 12px;${GREY}">${escape(b.text)}</p>`;
    case "heading":
      return `<p style="margin:28px 0 10px;font-size:18px">${escape(b.text)}</p>`;
    case "facts":
      return b.rows
        .map(
          ([k, v]) =>
            `<p style="margin:0 0 10px"><span style="${GREY}">${escape(k)}</span><br><strong>${escape(v)}</strong></p>`,
        )
        .join("\n");
    case "list":
      return `<ul style="margin:0 0 16px;padding-left:20px">${b.items.map((i) => `<li>${escape(i)}</li>`).join("")}</ul>`;
    case "button":
      return `<p style="margin:24px 0 16px"><a href="${escape(b.href)}" style="display:inline-block;background:#1c1c1a;color:#ffffff;text-decoration:none;padding:12px 24px">${escape(b.label)}</a></p>`;
  }
}

function blockText(b: Block): string {
  switch (b.kind) {
    case "facts":
      return b.rows.map(([k, v]) => `${k}: ${v}`).join("\n");
    case "list":
      return b.items.map((i) => `- ${i}`).join("\n");
    case "button":
      return `${b.label}: ${b.href}`;
    case "heading":
      return b.text.toUpperCase();
    default:
      return b.text;
  }
}

function compose(subject: string, name: string, blocks: Block[]) {
  const first = name.trim().split(/\s+/)[0] ?? "";
  const all: Block[] = [
    { kind: "p", text: first ? `Olá ${first},` : "Olá," },
    ...blocks,
    {
      kind: "small",
      text: `Alguma dúvida? Responda a este email ou escreva para ${SITE.company.email}.`,
    },
  ];
  return {
    subject,
    text: [...all.map(blockText), SITE.name].join("\n\n"),
    html: `<!doctype html>
<html lang="pt"><head><meta charset="utf-8"><title>${escape(subject)}</title></head>
<body style="margin:0;background:#f5f4f1;padding:24px 12px;font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#1c1c1a">
<div style="max-width:560px;margin:0 auto;background:#ffffff;padding:32px 24px">
<p style="margin:0 0 28px;font-size:22px;letter-spacing:1px">${escape(SITE.name)}</p>
${all.map(blockHtml).join("\n")}
</div></body></html>`,
  };
}

const itemLine = (i: EmailOrder["items"][number], price: boolean) => {
  const detail = [i.size, i.color].filter(Boolean).join(", ");
  return `${i.quantity} × ${i.title}${detail ? ` (${detail})` : ""}${price ? `: ${euro(i.unit_price * i.quantity)}` : ""}`;
};

// O servidor corre em UTC: a data é a de Portugal.
const day = (iso: string) =>
  new Intl.DateTimeFormat("pt-PT", { dateStyle: "long", timeZone: "Europe/Lisbon" }).format(
    new Date(iso),
  );

const facts = (rows: [string, string | null | undefined][]): Block => ({
  kind: "facts",
  rows: rows.filter((r): r is [string, string] => !!r[1]),
});

/**
 * Confirmação do contrato por escrito (Decreto-Lei n.º 24/2014, art. 6.º): valores, vendedor,
 * entrega, desistência e garantia. Tem de chegar ao cliente antes da entrega, no próprio texto do
 * email. Os textos seguem a página de termos: mudar nos dois sítios.
 */
function purchaseDetails(o: EmailOrder): Block[] {
  const c = SITE.company;
  return [
    { kind: "heading", text: "Valores" },
    { kind: "list", items: o.items.map((i) => itemLine(i, true)) },
    facts([
      ["Portes de envio", euro(o.shipping_cost)],
      ["Total, com IVA incluído", euro(o.total)],
      ["Pagamento", PAYMENT_STATUS[o.payment_status].label],
    ]),
    { kind: "heading", text: "Condições da compra" },
    {
      kind: "small",
      text: `Vendedor: ${c.legalName}, NIF ${c.nif}, ${companyLine()}. Email ${c.email}, telefone ${c.phone}.`,
    },
    {
      kind: "small",
      text: `Entrega: no prazo máximo de ${DELIVERY_MAX_DAYS} dias a contar da data da encomenda.`,
    },
    {
      kind: "small",
      text: `Desistência: pode desistir da compra, sem indicar motivo, no prazo de 14 dias a contar do dia em que recebe o último artigo. Avise-nos em «A minha conta», com a opção «Desistir da compra», ou por email para ${c.email}, e envie os artigos para a morada do vendedor nos 14 dias seguintes ao aviso. Devolvemos o que pagou, incluindo os portes de envio se devolver a encomenda completa, no prazo de 14 dias depois do aviso; podemos esperar até recebermos os artigos ou a prova de envio. O custo de envio da devolução é pago por si, exceto se o artigo tiver defeito ou não for o que encomendou.`,
    },
    {
      kind: "small",
      text: `Modelo de aviso de desistência: «Para ${c.legalName}, ${companyLine()}, ${c.email}: comunico que desisto da compra dos seguintes artigos: [artigos]. Encomenda ${orderRef(o.id)}, recebida em [data]. Nome: [nome]. Morada: [morada]. Data: [data]. Assinatura (só em papel): [assinatura]»`,
    },
    {
      kind: "small",
      text: "Garantia: os artigos têm garantia legal de três anos a contar da entrega, nos termos do Decreto-Lei n.º 84/2021.",
    },
    {
      kind: "small",
      text: `Litígios: pode recorrer ao ${SITE.ral.name} (${SITE.ral.url}) ou ao Livro de Reclamações (${SITE.complaintsBookUrl}).`,
    },
  ];
}

const accountButton = (siteUrl: string): Block => ({
  kind: "button",
  label: "Ver a encomenda",
  href: `${siteUrl}/account`,
});

/** 1. Logo após o pagamento: só os artigos e os dados do cliente. */
export function paidEmail(o: EmailOrder) {
  return compose("Compra confirmada", o.customer.name, [
    { kind: "p", text: "Recebemos o seu pagamento. Obrigado pela sua compra." },
    { kind: "heading", text: "Artigos" },
    { kind: "list", items: o.items.map((i) => itemLine(i, true)) },
    { kind: "heading", text: "Os seus dados" },
    facts([
      ["Nome", o.customer.name],
      ["Email", o.customer.email],
      ["Telefone", o.customer.phone],
      ["Morada de entrega", o.customer.address],
      ["NIF", o.customer.nif],
    ]),
    {
      kind: "p",
      text: "Se algum dado estiver errado, responda já a este email. A seguir enviamos o número da encomenda e os restantes detalhes.",
    },
  ]);
}

/** 2. Encomenda confirmada no painel: número, valores, entrega e condições. */
export function processingEmail(o: EmailOrder, siteUrl: string) {
  const ref = orderRef(o.id);
  return compose(`A sua encomenda ${ref} está em processamento`, o.customer.name, [
    { kind: "p", text: "Estamos a preparar a sua encomenda." },
    facts([
      ["Número da encomenda", ref],
      ["Data", day(o.created_at)],
      ["Morada de entrega", o.customer.address],
      ["Transportadora", o.carrier],
      ["Número de seguimento", o.tracking_number],
    ]),
    {
      kind: "p",
      text: o.carrier
        ? "Avisamos por email quando a encomenda for enviada."
        : "A transportadora que faz a entrega costuma ser atribuída só quando a encomenda chega ao país de destino. Avisamos por email quando a encomenda for enviada.",
    },
    accountButton(siteUrl),
    ...purchaseDetails(o),
  ]);
}

/** 3. Encomenda enviada. Leva também as condições se o email de processamento não tiver seguido. */
export function shippedEmail(o: EmailOrder, siteUrl: string, withDetails = false) {
  const ref = orderRef(o.id);
  const link = trackingLink(o);
  return compose(`A sua encomenda ${ref} foi enviada`, o.customer.name, [
    { kind: "p", text: `A sua encomenda ${ref} foi enviada e está a caminho.` },
    facts([
      ["Transportadora", o.carrier],
      ["Número de seguimento", o.tracking_number],
      ["Morada de entrega", o.customer.address],
    ]),
    ...(link
      ? ([
          { kind: "button", label: "Seguir a encomenda", href: link },
          {
            kind: "small",
            text: "O seguimento pode demorar um ou dois dias a mostrar os primeiros movimentos.",
          },
        ] as Block[])
      : []),
    ...(withDetails
      ? purchaseDetails(o)
      : ([
          { kind: "heading", text: "Artigos" },
          { kind: "list", items: o.items.map((i) => itemLine(i, false)) },
        ] as Block[])),
    { kind: "p", text: `Também pode ver a encomenda na sua conta: ${siteUrl}/account` },
  ]);
}
