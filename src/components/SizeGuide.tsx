import { useMemo, useState } from "react";
import { Ruler } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  formatMeasure,
  hasAsianSizing,
  normalizeSize,
  referenceChart,
  referenceRowFor,
  supplierChart,
} from "@/lib/size-guide";

type Props = {
  product: {
    category?: string | null;
    garment_type?: string | null;
    gender?: string | null;
    description?: string | null;
    size_options?: string[] | null;
  };
  /** Tamanho escolhido na página, para destacar a linha correspondente. */
  selected?: string | undefined;
};

/** Botão «Guia de tamanhos» + janela com a tabela do fornecedor e as equivalências EU/EUA/China. */
export function SizeGuide({ product, selected }: Props) {
  const supplier = useMemo(() => supplierChart(product), [product]);
  const reference = useMemo(() => referenceChart(product), [product]);
  const asian = useMemo(() => hasAsianSizing(product), [product]);
  const [unit, setUnit] = useState<"cm" | "in">("cm");
  if (!supplier && !reference) return null;

  const chosen = selected ? normalizeSize(selected) : undefined;
  const refRows = reference ? referenceRowFor(reference, selected, asian) : [];
  const unitLabel = unit === "cm" ? "cm" : "pol.";

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          <Ruler className="size-4" aria-hidden />
          Guia de tamanhos
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Guia de tamanhos</DialogTitle>
          <DialogDescription>
            Compare as suas medidas com a tabela antes de escolher. Medidas em{" "}
            {unit === "cm" ? "centímetros" : "polegadas"}.
          </DialogDescription>
        </DialogHeader>

        <div role="group" aria-label="Unidade" className="flex w-fit border text-sm">
          {(["cm", "in"] as const).map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={unit === u}
              onClick={() => setUnit(u)}
              className={`px-3 py-1.5 transition-colors ${unit === u ? "bg-foreground text-background" : "hover:bg-muted"}`}
            >
              {u === "cm" ? "cm" : "polegadas"}
            </button>
          ))}
        </div>

        {asian && (
          <p className="border-l-2 border-foreground bg-muted/50 px-3 py-2 text-sm">
            <strong className="font-medium">Tamanhos asiáticos.</strong> Este artigo veste 1 a 2
            tamanhos abaixo do habitual na Europa. Escolha pelas medidas em cm ou, na dúvida, um
            tamanho acima do que costuma usar.
          </p>
        )}

        {supplier && (
          <section aria-labelledby="sg-fornecedor" className="mt-2">
            <h3 id="sg-fornecedor" className="text-sm font-medium">
              Medidas deste artigo (fornecedor)
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {supplier.metric.every(Boolean)
                ? "Medidas da peça estendida, não do corpo. Pode haver uma diferença de 1 a 3 cm."
                : "Tabela do fabricante. Escolha pelo comprimento do pé."}
            </p>
            <Table
              head={[
                "Tamanho",
                ...supplier.columns.map((c, i) => (supplier.metric[i] ? `${c} (${unitLabel})` : c)),
              ]}
              rows={supplier.rows.map((r) => ({
                key: r.size,
                active: r.size === chosen,
                cells: [
                  r.size,
                  ...r.values.map((v, i) =>
                    supplier.metric[i]
                      ? formatMeasure(v, unit)
                      : (v?.toLocaleString("pt-PT") ?? "—"),
                  ),
                ],
              }))}
            />
          </section>
        )}

        {reference && (
          <section aria-labelledby="sg-referencia" className="mt-4">
            <h3 id="sg-referencia" className="text-sm font-medium">
              {reference.title}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {supplier
                ? "Referência geral, média de marcas europeias, americanas e chinesas."
                : "O fornecedor não tem tabela própria; use esta média de marcas europeias, americanas e chinesas."}{" "}
              Medidas do corpo.
            </p>
            <Table
              head={[
                ...reference.columns.map((c) => (c.metric ? `${c.label} (${unitLabel})` : c.label)),
                ...(asian && reference.rows[0]?.china ? ["Etiqueta asiática"] : []),
              ]}
              rows={reference.rows.map((r) => ({
                key: r.key,
                active: refRows.includes(r.key),
                cells: [
                  ...r.cells.map((c, i) =>
                    reference.columns[i]?.metric && typeof c !== "string"
                      ? formatMeasure(c, unit)
                      : typeof c === "number"
                        ? c.toLocaleString("pt-PT")
                        : String(c),
                  ),
                  ...(asian && r.china ? [r.china.join(" ou ") || "—"] : []),
                ],
              }))}
            />
            {asian && reference.rows[0]?.china && (
              <p className="mt-2 text-xs text-muted-foreground">
                Procure o seu tamanho europeu e escolha na loja o da coluna «Etiqueta asiática».
              </p>
            )}
          </section>
        )}

        {reference && (
          <section aria-labelledby="sg-medir" className="mt-4">
            <h3 id="sg-medir" className="text-sm font-medium">
              Como medir
            </h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {reference.howTo.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Table({
  head,
  rows,
}: {
  head: string[];
  rows: { key: string; active: boolean; cells: string[] }[];
}) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="num w-full min-w-max border-collapse text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            {head.map((h) => (
              <th key={h} scope="col" className="whitespace-nowrap py-2 pr-4 font-normal">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.key}
              aria-current={r.active || undefined}
              className={`border-b ${r.active ? "bg-foreground text-background" : ""}`}
            >
              {r.cells.map((c, i) =>
                i === 0 ? (
                  <th
                    key={i}
                    scope="row"
                    className="whitespace-nowrap py-2 pr-4 text-left font-medium"
                  >
                    {c}
                  </th>
                ) : (
                  <td key={i} className="whitespace-nowrap py-2 pr-4">
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
