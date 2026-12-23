import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StatusPill } from "@/components/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { OrderItemRow, ReturnKind, ReturnRequestRow } from "@/integrations/supabase/types";
import { dateTime } from "@/lib/orders";
import {
  EVIDENCE_BUCKET,
  EVIDENCE_TYPES,
  MAX_FILES,
  MAX_FILE_BYTES,
  RETURN_KIND,
  RETURN_STATUS,
  fileType,
  remainingUnits,
  returnItems,
  returnOptions,
  withdrawalDeadline,
} from "@/lib/returns";
import { prepareReturnUploads, requestReturn } from "@/lib/returns.functions";
import { SITE, companyLine } from "@/lib/site";

type Item = Pick<OrderItemRow, "id" | "title" | "quantity" | "size" | "color">;
type Request = Pick<ReturnRequestRow, "id" | "kind" | "status" | "items" | "reply" | "created_at">;
export type OrderReturnsProps = {
  order: {
    id: string;
    status: string;
    payment_status: string;
    delivered_at: string | null;
    order_items: Item[];
  };
  requests: Request[];
  email: string;
  name: string;
};

const day = (d: Date) => new Intl.DateTimeFormat("pt-PT", { dateStyle: "long" }).format(d);
const itemName = (i: { title: string; size: string | null; color: string | null }) =>
  [i.title, i.size, i.color].filter(Boolean).join(" · ");

/** Devoluções dentro da encomenda: pedidos feitos e formulário para um novo. */
export function OrderReturns({ order, requests, email, name }: OrderReturnsProps) {
  const [form, setForm] = useState<"withdrawal" | "problem" | null>(null);
  const [done, setDone] = useState<{ kind: ReturnKind; emailed: boolean; at: string } | null>(null);
  const options = returnOptions(order);
  const left = remainingUnits(order.order_items, requests);
  const available = order.order_items.filter((i) => (left[i.id] ?? 0) > 0);
  const canAsk = available.length > 0 && (options.withdrawal || options.problem);
  if (!canAsk && !requests.length && !done) return null;

  return (
    <div className="w-full space-y-3">
      {requests.map((r) => (
        <div key={r.id} className="border-l-2 pl-3 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{RETURN_KIND[r.kind]}</span>
            <StatusPill tone={RETURN_STATUS[r.status].tone}>
              {RETURN_STATUS[r.status].label}
            </StatusPill>
          </p>
          <p className="text-muted-foreground">
            {returnItems(r.items)
              .map((i) => `${i.quantity} × ${itemName(i)}`)
              .join(", ")}
            . Pedido em {dateTime(r.created_at)}.
          </p>
          {r.reply && <p className="mt-1 whitespace-pre-wrap">{r.reply}</p>}
        </div>
      ))}
      {done && (
        <p role="status" className="bg-muted p-3 text-sm">
          {done.kind === "withdrawal" ? "Desistência registada" : "Pedido registado"} em{" "}
          {dateTime(done.at)}.{" "}
          {done.emailed
            ? `Enviámos a confirmação para ${email}.`
            : `Não conseguimos enviar o email de confirmação. O pedido está registado; se precisar da confirmação por escrito, escreva para ${SITE.company.email}.`}
        </p>
      )}
      {canAsk && !form && (
        <div className="flex flex-wrap gap-2">
          {options.withdrawal && (
            <Button variant="outline" size="sm" onClick={() => setForm("withdrawal")}>
              Desistir da compra
            </Button>
          )}
          {options.problem && (
            <Button variant="outline" size="sm" onClick={() => setForm("problem")}>
              Artigo com defeito ou errado
            </Button>
          )}
        </div>
      )}
      {canAsk && form && (
        <ReturnForm
          key={form}
          mode={form}
          order={order}
          items={available}
          left={left}
          email={email}
          name={name}
          onClose={() => setForm(null)}
          onDone={(r) => {
            setDone(r);
            setForm(null);
          }}
        />
      )}
    </div>
  );
}

function ReturnForm({
  mode,
  order,
  items,
  left,
  email,
  name: initialName,
  onClose,
  onDone,
}: {
  mode: "withdrawal" | "problem";
  order: OrderReturnsProps["order"];
  items: Item[];
  left: Record<string, number>;
  email: string;
  name: string;
  onClose: () => void;
  onDone: (r: { kind: ReturnKind; emailed: boolean; at: string }) => void;
}) {
  const qc = useQueryClient();
  // O mesmo identificador em todas as tentativas: repetir o envio não cria outro pedido.
  const [id] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState<ReturnKind>(mode === "withdrawal" ? "withdrawal" : "defective");
  const [name, setName] = useState(initialName);
  const [units, setUnits] = useState<Record<string, number>>(() =>
    // Só um artigo, ou desistência: já vem tudo escolhido.
    mode === "withdrawal" || items.length === 1
      ? Object.fromEntries(items.map((i) => [i.id, left[i.id]!]))
      : {},
  );
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [uploaded, setUploaded] = useState<Map<File, string>>(() => new Map());
  const [noVideo, setNoVideo] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const withdrawal = mode === "withdrawal";
  const f = `r-${order.id}`;

  const submit = useMutation({
    mutationFn: async () => {
      const chosen = items.flatMap((i) =>
        units[i.id] ? [{ id: i.id, quantity: units[i.id]! }] : [],
      );
      if (!chosen.length) throw new Error("Escolha pelo menos um artigo.");
      if (!withdrawal) {
        if (description.trim().length < 10)
          throw new Error("Descreva o problema em poucas palavras.");
        if (!noVideo && !files.some((x) => fileType(x).startsWith("video/")))
          throw new Error("Junte o vídeo da abertura ou indique que não o tem.");
      }
      const paths = new Map(uploaded);
      const missing = files.filter((x) => !paths.has(x));
      if (missing.length) {
        setProgress("A preparar o envio…");
        const targets = await prepareReturnUploads({
          data: {
            orderId: order.id,
            files: missing.map((x) => ({ type: fileType(x), size: x.size })),
          },
        });
        for (const [n, file] of missing.entries()) {
          setProgress(`A enviar ficheiro ${n + 1} de ${missing.length}…`);
          const { path, token } = targets[n]!;
          const { error: uploadError } = await supabase.storage
            .from(EVIDENCE_BUCKET)
            .uploadToSignedUrl(path, token, file, { contentType: fileType(file) });
          if (uploadError)
            throw new Error(
              `Não foi possível enviar «${file.name}». Verifique a ligação e tente de novo.`,
            );
          paths.set(file, path);
          setUploaded(new Map(paths));
        }
      }
      setProgress("A registar o pedido…");
      return requestReturn({
        data: {
          id,
          orderId: order.id,
          kind,
          name,
          items: chosen,
          description,
          evidence: files.map((x) => paths.get(x)!),
          noVideo,
        },
      });
    },
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ["account"] });
      onDone({ kind, emailed: r.emailed, at: r.createdAt });
    },
    onError: (e: Error) => setError(e.message),
    onSettled: () => setProgress(""),
  });

  function addFiles(list: FileList | null) {
    const added = [...(list ?? [])];
    setError("");
    if (added.some((x) => !EVIDENCE_TYPES[fileType(x)]))
      return setError("Use vídeos MP4 ou MOV, ou fotografias.");
    const big = added.find((x) => x.size > MAX_FILE_BYTES);
    if (big)
      return setError(
        `«${big.name}» tem mais de 50 MB. Grave um vídeo mais curto ou com menos resolução.`,
      );
    if (files.length + added.length > MAX_FILES)
      return setError(`Pode juntar até ${MAX_FILES} ficheiros.`);
    setFiles((v) => [...v, ...added]);
  }

  return (
    <form
      className="space-y-4 border p-4 text-sm"
      aria-label={withdrawal ? "Desistir da compra" : "Artigo com defeito ou errado"}
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        submit.mutate();
      }}
    >
      <div>
        <p className="text-lg font-medium">
          {withdrawal ? "Desistir da compra" : "Artigo com defeito ou errado"}
        </p>
        <p className="mt-1 text-muted-foreground">
          {withdrawal
            ? order.delivered_at
              ? `Pode desistir até ${day(withdrawalDeadline(order.delivered_at))}, sem indicar motivo.`
              : "Pode desistir até 14 dias depois de receber a encomenda, sem indicar motivo."
            : "Conte-nos o que aconteceu. Não paga o envio da devolução."}
        </p>
      </div>

      {!withdrawal && (
        <fieldset>
          <legend className="font-medium">O que aconteceu?</legend>
          <div className="mt-2 flex flex-wrap gap-4">
            {(["defective", "wrong_item"] as const).map((k) => (
              <label key={k} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`${f}-kind`}
                  checked={kind === k}
                  onChange={() => setKind(k)}
                />
                {k === "defective" ? "Tem defeito" : "Não é o que encomendei"}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className="font-medium">Artigos</legend>
        <ul className="mt-2 space-y-2">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={!!units[i.id]}
                  onChange={(e) =>
                    setUnits((v) => ({ ...v, [i.id]: e.target.checked ? left[i.id]! : 0 }))
                  }
                />
                {itemName(i)}
              </label>
              {!!units[i.id] && left[i.id]! > 1 && (
                <select
                  aria-label={`Quantidade de ${i.title}`}
                  value={units[i.id]}
                  onChange={(e) => setUnits((v) => ({ ...v, [i.id]: Number(e.target.value) }))}
                  className="h-8 rounded border bg-background px-2"
                >
                  {Array.from({ length: left[i.id]! }, (_, n) => (
                    <option key={n} value={n + 1}>
                      {n + 1}
                    </option>
                  ))}
                </select>
              )}
            </li>
          ))}
        </ul>
      </fieldset>

      {!withdrawal && (
        <>
          <div>
            <Label htmlFor={`${f}-text`}>Descrição do problema</Label>
            <Textarea
              id={`${f}-text`}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor={`${f}-files`}>Vídeo da abertura da embalagem e fotografias</Label>
            <p id={`${f}-hint`} className="mt-1 text-muted-foreground">
              Mostre a etiqueta de envio, a abertura e o artigo recebido. Até {MAX_FILES} ficheiros
              de 50 MB, cerca de 30 segundos de vídeo.
            </p>
            <input
              id={`${f}-files`}
              type="file"
              multiple
              accept="video/mp4,video/quicktime,video/webm,video/3gpp,image/*"
              aria-describedby={`${f}-hint`}
              disabled={submit.isPending}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
              className="mt-2 block w-full file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-solid file:border-foreground/70 file:bg-transparent file:px-3 file:py-1.5 file:text-sm file:text-foreground"
            />
            {files.length > 0 && (
              <ul className="mt-2 space-y-1">
                {files.map((x, n) => (
                  <li key={n} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate">{x.name}</span>
                    <button
                      type="button"
                      disabled={submit.isPending}
                      onClick={() => setFiles((v) => v.filter((y) => y !== x))}
                      className="underline underline-offset-4"
                      aria-label={`Retirar ${x.name}`}
                    >
                      Retirar
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <label className="mt-3 flex items-start gap-2">
              <input
                type="checkbox"
                checked={noVideo}
                onChange={(e) => setNoVideo(e.target.checked)}
                className="mt-1"
              />
              <span>
                Não tenho vídeo da abertura. Pode enviar o pedido na mesma; junte fotografias, se
                puder.
              </span>
            </label>
          </div>
        </>
      )}

      <div>
        <Label htmlFor={`${f}-name`}>Nome</Label>
        <Input
          id={`${f}-name`}
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1"
        />
        <p className="mt-1 text-muted-foreground">A confirmação vai para {email}.</p>
      </div>

      {withdrawal && (
        <p className="text-muted-foreground">
          {order.status === "shipped" || order.status === "delivered"
            ? "Depois de confirmar, tem"
            : "Se os artigos já não puderem ser travados e os receber, tem"}{" "}
          14 dias para os enviar para {SITE.company.legalName}, {companyLine()}. O envio da
          devolução é pago por si.
        </p>
      )}

      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={submit.isPending}>
          {submit.isPending
            ? progress || "A enviar…"
            : withdrawal
              ? "Confirmar desistência"
              : "Enviar pedido"}
        </Button>
        <Button type="button" variant="outline" disabled={submit.isPending} onClick={onClose}>
          Voltar
        </Button>
      </div>
    </form>
  );
}
