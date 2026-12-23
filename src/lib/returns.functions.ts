import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin } from "@/lib/admin-guard";
import { returnSchema, returnUpdateSchema, uploadSchema } from "@/lib/returns";
import { SITE } from "@/lib/site";

function parse<T extends z.ZodType>(schema: T, d: unknown): z.output<T> {
  const r = schema.safeParse(d);
  if (!r.success) throw new Error(r.error.issues[0]?.message ?? "Dados inválidos.");
  return r.data;
}

async function mailer() {
  const { emailConfigured, sendEmail } = await import("@/server/email");
  const { getRequestUrl } = await import("@tanstack/react-start/server");
  return {
    configured: emailConfigured(),
    siteUrl: SITE.url || getRequestUrl().origin,
    send: sendEmail,
  };
}

/** Conta: prepara o envio do vídeo e das fotografias de um pedido. */
export const prepareReturnUploads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => parse(uploadSchema, d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createUploads } = await import("@/server/returns");
    return createUploads(supabaseAdmin, context.userId, data);
  });

/** Conta: regista o pedido e envia o aviso de receção. */
export const requestReturn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => parse(returnSchema, d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createReturn } = await import("@/server/returns");
    const email = context.claims["email"];
    return createReturn(
      supabaseAdmin,
      { id: context.userId, email: typeof email === "string" && email ? email : null },
      data,
      await mailer(),
    );
  });

/** Painel: muda o estado, responde e avisa o cliente. */
export const saveReturn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => parse(returnUpdateSchema, d))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { updateReturn } = await import("@/server/returns");
    return updateReturn(context.supabase, data, await mailer());
  });

/** Painel: vídeo e fotografias de um pedido. */
export const returnEvidence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => parse(z.object({ id: z.string().uuid() }), d))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { evidenceUrls } = await import("@/server/returns");
    return evidenceUrls(supabaseAdmin, data.id);
  });
