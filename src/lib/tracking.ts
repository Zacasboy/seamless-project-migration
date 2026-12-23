import { z } from "zod";
import { SITE } from "@/lib/site";
import { orderRef } from "@/lib/orders";

// Seguimento das encomendas: validação, ligação de seguimento e texto do email de envio.

const optional = (v: string) => v || null;

export const orderUpdateSchema = z.object({
  orderId: z.string().uuid(),
  status: z.enum(["pending", "confirmed", "shipped", "delivered", "cancelled"]),
  admin_notes: z.string().trim().max(2000).transform(optional),
  carrier: z.string().trim().max(60, "Nome da transportadora demasiado longo.").transform(optional),
  tracking_number: z
    .string()
    .transform((v) => v.replace(/\s+/g, "").toUpperCase())
    .pipe(
      z
        .string()
        .regex(
          /^([A-Z0-9-]{4,40})?$/,
          "O número de seguimento só pode ter letras, números e hífenes (4 a 40).",
        ),
    )
    .transform(optional),
  tracking_url: z
    .string()
    .trim()
    .max(500, "Ligação demasiado longa.")
    .refine((v) => !v || (/^https:\/\//.test(v) && URL.canParse(v)), {
      message: "A ligação de seguimento tem de começar por https://",
    })
    .transform(optional),
  notify: z.boolean(),
});

export type OrderUpdate = z.output<typeof orderUpdateSchema>;

type Tracking = { tracking_number: string | null; tracking_url: string | null };

/** Página de seguimento: a ligação indicada no painel ou, sem ela, a pesquisa do 17TRACK, que reconhece a transportadora. */
export function trackingLink(t: Tracking): string | null {
  if (t.tracking_url && /^https:\/\//.test(t.tracking_url)) return t.tracking_url;
  return t.tracking_number
    ? `https://t.17track.net/pt#nums=${encodeURIComponent(t.tracking_number)}`
    : null;
}

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

export type ShippedOrder = Tracking & {
  id: string;
  carrier: string | null;
  name: string;
  address: string;
  items: { title: string; quantity: number; size: string | null; color: string | null }[];
};

/** Email «A sua encomenda foi enviada», em texto simples e HTML. */
export function shippedEmail(o: ShippedOrder, siteUrl: string) {
  const ref = orderRef(o.id);
  const link = trackingLink(o);
  const account = `${siteUrl}/account`;
  const first = o.name.trim().split(/\s+/)[0] ?? "";
  const hello = first ? `Olá ${first},` : "Olá,";
  const items = o.items.map((i) => {
    const detail = [i.size, i.color].filter(Boolean).join(", ");
    return `${i.quantity} × ${i.title}${detail ? ` (${detail})` : ""}`;
  });
  const facts: [string, string][] = [];
  if (o.carrier) facts.push(["Transportadora", o.carrier]);
  if (o.tracking_number) facts.push(["Número de seguimento", o.tracking_number]);
  if (o.address) facts.push(["Morada de entrega", o.address]);
  const intro = `A sua encomenda ${ref} foi enviada e está a caminho.`;
  const wait = link
    ? "O seguimento pode demorar um ou dois dias a mostrar os primeiros movimentos."
    : "";
  const help = `Alguma dúvida? Responda a este email ou escreva para ${SITE.company.email}.`;

  const text = [
    hello,
    intro,
    facts.map(([k, v]) => `${k}: ${v}`).join("\n"),
    link ? `Seguir a encomenda: ${link}\n${wait}` : "",
    `Artigos:\n${items.map((i) => `- ${i}`).join("\n")}`,
    `Também pode ver a encomenda na sua conta: ${account}`,
    help,
    SITE.name,
  ]
    .filter(Boolean)
    .join("\n\n");

  const p = (html: string) => `<p style="margin:0 0 16px">${html}</p>`;
  const html = `<!doctype html>
<html lang="pt"><head><meta charset="utf-8"><title>Encomenda enviada</title></head>
<body style="margin:0;background:#f5f4f1;padding:24px 12px;font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#1c1c1a">
<div style="max-width:560px;margin:0 auto;background:#ffffff;padding:32px 24px">
<p style="margin:0 0 28px;font-size:22px;letter-spacing:1px">${escape(SITE.name)}</p>
${p(escape(hello))}
${p(escape(intro))}
${facts
  .map(
    ([k, v]) =>
      `<p style="margin:0 0 10px"><span style="color:#6b6963;font-size:14px">${escape(k)}</span><br><strong>${escape(v)}</strong></p>`,
  )
  .join("\n")}
${
  link
    ? `<p style="margin:24px 0 12px"><a href="${escape(link)}" style="display:inline-block;background:#1c1c1a;color:#ffffff;text-decoration:none;padding:12px 24px">Seguir a encomenda</a></p>
<p style="margin:0 0 24px;color:#6b6963;font-size:14px">${escape(wait)}</p>`
    : ""
}
<p style="margin:24px 0 8px;color:#6b6963;font-size:14px">Artigos</p>
<ul style="margin:0 0 24px;padding-left:20px">${items.map((i) => `<li>${escape(i)}</li>`).join("")}</ul>
${p(`Também pode ver a encomenda <a href="${escape(account)}" style="color:#1c1c1a">na sua conta</a>.`)}
<p style="margin:0;color:#6b6963;font-size:14px">${escape(help)}</p>
</div></body></html>`;

  return { subject: `A sua encomenda ${ref} foi enviada`, text, html };
}
