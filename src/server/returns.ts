import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  EVIDENCE_BUCKET,
  EVIDENCE_TYPES,
  receiptEmail,
  remainingUnits,
  returnOptions,
  returnUpdateEmail,
  shopNoticeEmail,
  type ReturnInput,
  type ReturnItem,
  type ReturnUpdate,
} from "@/lib/returns";
import { SITE } from "@/lib/site";
import type { Email } from "@/server/email";

// Pedidos de devolução. `db` é o cliente com service role: cada função confirma de quem é a encomenda.

type Db = SupabaseClient<Database>;
type Mailer = { configured: boolean; siteUrl: string; send: (mail: Email) => Promise<void> };

/** Ficheiros guardados por encomenda, incluindo os de pedidos que não chegaram a ser enviados. */
const MAX_STORED = 15;

async function ownOrder(db: Db, orderId: string, userId: string) {
  const { data, error } = await db
    .from("orders")
    .select(
      "id,status,payment_status,delivered_at,order_items(id,title,quantity,unit_price,size,color)",
    )
    .eq("id", orderId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("[devolução]", error.message);
    throw new Error("Não foi possível ler a encomenda. Tente de novo.");
  }
  if (!data) throw new Error("Encomenda não encontrada.");
  return data;
}

/** Endereços temporários para o navegador enviar os ficheiros diretamente para o espaço privado. */
export async function createUploads(
  db: Db,
  userId: string,
  input: { orderId: string; files: { type: string; size: number }[] },
) {
  const order = await ownOrder(db, input.orderId, userId);
  if (!returnOptions(order).problem)
    throw new Error("Esta encomenda ainda não aceita este pedido.");
  const bucket = db.storage.from(EVIDENCE_BUCKET);
  const { data: stored, error } = await bucket.list(order.id, { limit: 100 });
  if (error) throw new Error("Não foi possível preparar o envio dos ficheiros. Tente de novo.");
  if (stored.length + input.files.length > MAX_STORED)
    throw new Error(
      `Esta encomenda já tem demasiados ficheiros. Envie o pedido sem ficheiros novos ou escreva para ${SITE.company.email}.`,
    );
  return Promise.all(
    input.files.map(async (f) => {
      const path = `${order.id}/${randomUUID()}.${EVIDENCE_TYPES[f.type]}`;
      const { data, error: urlError } = await bucket.createSignedUploadUrl(path);
      if (urlError)
        throw new Error("Não foi possível preparar o envio dos ficheiros. Tente de novo.");
      return { path, token: data.token };
    }),
  );
}

export async function createReturn(
  db: Db,
  user: { id: string; email: string | null },
  input: ReturnInput,
  mailer: Mailer,
): Promise<{ createdAt: string; emailed: boolean }> {
  const order = await ownOrder(db, input.orderId, user.id);
  const { data: previous, error: previousError } = await db
    .from("return_requests")
    .select("id,status,items,created_at,receipt_email_at")
    .eq("order_id", order.id);
  if (previousError) {
    console.error("[devolução]", previousError.message);
    throw new Error("Não foi possível registar o pedido. Tente de novo.");
  }
  // O mesmo pedido enviado outra vez (ligação lenta, dois toques): devolve o que já existe.
  const same = previous.find((r) => r.id === input.id);
  if (same) return { createdAt: same.created_at, emailed: !!same.receipt_email_at };

  const withdrawal = input.kind === "withdrawal";
  const options = returnOptions(order);
  if (withdrawal ? !options.withdrawal : !options.problem)
    throw new Error(
      `Já não é possível fazer este pedido aqui. Escreva para ${SITE.company.email}.`,
    );

  const left = remainingUnits(order.order_items, previous);
  const items: ReturnItem[] = input.items.map((i) => {
    const line = order.order_items.find((l) => l.id === i.id);
    if (!line) throw new Error("Um dos artigos não pertence a esta encomenda.");
    if (i.quantity > (left[line.id] ?? 0))
      throw new Error(`Já existe um pedido para «${line.title}».`);
    return {
      order_item_id: line.id,
      title: line.title,
      size: line.size,
      color: line.color,
      quantity: i.quantity,
      unit_price: Number(line.unit_price),
    };
  });

  const evidence = withdrawal ? [] : [...new Set(input.evidence)];
  if (evidence.length) {
    const { data: stored, error } = await db.storage
      .from(EVIDENCE_BUCKET)
      .list(order.id, { limit: 100 });
    const names = new Set((stored ?? []).map((f) => `${order.id}/${f.name}`));
    if (error || evidence.some((p) => !names.has(p)))
      throw new Error("Um dos ficheiros não chegou. Volte a enviar o pedido.");
  }

  const { data: saved, error } = await db
    .from("return_requests")
    .insert({
      id: input.id,
      order_id: order.id,
      user_id: user.id,
      kind: input.kind,
      customer_name: input.name,
      items: items as unknown as Json,
      description: withdrawal ? null : input.description,
      evidence,
      no_video: !withdrawal && input.noVideo,
    })
    .select("id,order_id,kind,customer_name,description,created_at")
    .single();
  if (error) {
    console.error("[devolução]", error.message);
    throw new Error("Não foi possível registar o pedido. Tente de novo.");
  }

  // O pedido já conta. Um email que falha não o desfaz: fica assinalado no painel.
  if (!mailer.configured) return { createdAt: saved.created_at, emailed: false };
  const mail = { ...saved, items };
  const send = async (to: string, m: Omit<Email, "to">) => {
    try {
      await mailer.send({ to, ...m });
      return true;
    } catch (e) {
      console.error("[email de devolução]", saved.id, (e as Error).message);
      return false;
    }
  };
  const [emailed] = await Promise.all([
    user.email ? send(user.email, receiptEmail(mail, order, mailer.siteUrl)) : false,
    send(SITE.company.email, shopNoticeEmail(mail, mailer.siteUrl)),
  ]);
  if (emailed) {
    const { error: markError } = await db
      .from("return_requests")
      .update({ receipt_email_at: new Date().toISOString() })
      .eq("id", saved.id);
    if (markError) console.error("[email de devolução]", saved.id, markError.message);
  }
  return { createdAt: saved.created_at, emailed };
}

/** Painel: `db` leva a sessão do administrador, por isso as regras da base de dados também se aplicam. */
export async function updateReturn(
  db: Db,
  input: ReturnUpdate,
  mailer: Mailer,
): Promise<{ email: "sent" | "skipped" | "not_configured" | "no_address" | "failed" }> {
  const { data: r, error } = await db
    .from("return_requests")
    .update({ status: input.status, reply: input.reply, updated_at: new Date().toISOString() })
    .eq("id", input.id)
    .select("order_id,user_id,customer_name,status,reply")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!r) throw new Error("Pedido não encontrado.");
  if (!input.notify) return { email: "skipped" };
  if (!mailer.configured) return { email: "not_configured" };
  const { data: profile } = await db
    .from("profiles")
    .select("email")
    .eq("id", r.user_id)
    .maybeSingle();
  if (!profile?.email) return { email: "no_address" };
  try {
    await mailer.send({ to: profile.email, ...returnUpdateEmail(r, mailer.siteUrl) });
    return { email: "sent" };
  } catch (e) {
    console.error("[email de devolução]", input.id, (e as Error).message);
    return { email: "failed" };
  }
}

/** Endereços de leitura válidos durante uma hora. */
export async function evidenceUrls(db: Db, id: string) {
  const { data: r, error } = await db
    .from("return_requests")
    .select("evidence")
    .eq("id", id)
    .maybeSingle();
  if (error || !r) throw new Error("Pedido não encontrado.");
  if (!r.evidence.length) return [];
  const { data, error: urlError } = await db.storage
    .from(EVIDENCE_BUCKET)
    .createSignedUrls(r.evidence, 3600);
  if (urlError) throw new Error("Não foi possível abrir os ficheiros.");
  return data.flatMap((f) => (f.path && f.signedUrl ? [{ path: f.path, url: f.signedUrl }] : []));
}
