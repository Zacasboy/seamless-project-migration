import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/admin/AdminHeader";
import { getUnusedImages, removeUnusedImages } from "@/lib/storage-cleanup.functions";

function mb(bytes: number) {
  return `${(bytes / 1024 / 1024).toLocaleString("pt-PT", { maximumFractionDigits: 1 })} MB`;
}

function day(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("pt-PT") : "";
}

/** Definições › Imagens sem uso: encontra e apaga recortes e fotografias que nenhuma página usa. */
export function UnusedImagesPanel() {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const q = useQuery({
    queryKey: ["admin", "unused-images"],
    queryFn: () => getUnusedImages(),
    staleTime: 60_000,
  });
  const del = useMutation({
    mutationFn: () => removeUnusedImages(),
    onSuccess: (r) => {
      toast.success(
        r.removed
          ? `${r.removed} imagens apagadas (${mb(r.bytes)} libertados)`
          : "Não havia imagens para apagar",
      );
      setConfirm(false);
      void qc.invalidateQueries({ queryKey: ["admin", "unused-images"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const s = q.data;
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-xl">Imagens sem uso</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Recortes e fotografias de conjuntos guardados no Supabase que nenhum produto ou conjunto
            usa, normalmente tentativas substituídas por versões novas. As imagens das últimas 24
            horas ficam sempre, porque podem estar num conjunto ainda por guardar.
          </p>
        </div>
        {s && s.count > 0 && !confirm && (
          <Button variant="outline" onClick={() => setConfirm(true)}>
            Apagar {s.count} imagens
          </Button>
        )}
      </div>

      <div className="mt-4 text-sm" aria-live="polite">
        {q.isLoading && <p className="text-muted-foreground">A procurar…</p>}
        {q.isError && (
          <p role="alert" className="text-destructive">
            {(q.error as Error).message}
          </p>
        )}
        {s && s.count === 0 && <p className="text-muted-foreground">Não há imagens sem uso.</p>}
        {s && s.count > 0 && (
          <p>
            <b className="num">{s.count}</b> imagens sem uso, <b className="num">{mb(s.bytes)}</b>,
            de {day(s.oldest)} a {day(s.newest)}.
          </p>
        )}
      </div>

      {confirm && s && (
        <div
          role="alertdialog"
          aria-label="Confirmar"
          className="notice-warn mt-4 rounded-[var(--radius)] p-4 text-sm"
        >
          <p>
            Apagar {s.count} imagens ({mb(s.bytes)})? Não há forma de as recuperar. As imagens em
            uso não são tocadas.
          </p>
          <div className="mt-3 flex gap-2">
            <Button variant="destructive" onClick={() => del.mutate()} disabled={del.isPending}>
              {del.isPending ? "A apagar…" : "Apagar definitivamente"}
            </Button>
            <Button variant="outline" onClick={() => setConfirm(false)} disabled={del.isPending}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
