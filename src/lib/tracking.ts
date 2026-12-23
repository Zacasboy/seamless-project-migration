import { z } from "zod";

// Seguimento das encomendas: validação e ligação de seguimento.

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
