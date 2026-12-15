import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Mannequin3DPreview } from "@/components/outfit/Mannequin3DPreview";
import { Button } from "@/components/ui/button";
import {
  FIT_LABEL,
  KIND_LABEL,
  LOWER_FITS,
  MATERIAL_LABEL,
  UPPER_FITS,
  type Fit,
  type GarmentKind,
  type Material,
} from "@/lib/garment/classify";
import { STATUS_LABEL, type RepresentationStatus } from "@/lib/garment/registry";
import {
  FLAGS,
  finalStatus,
  useSaveGarmentReview,
  type Flag,
  type GarmentReview,
} from "@/lib/garment/reviews";
import {
  dressMannequin,
  profileFor,
  type Garment,
  type GarmentPiece,
} from "@/lib/mannequin-outfit";

const SOURCE_LABEL = {
  fabricante: "indicado pelo fornecedor",
  nome: "dito no nome do produto",
  tipo: "habitual deste tipo de peça (não confirmado)",
  desconhecido: "desconhecido",
} as const;

export function StatusBadge({ status }: { status: RepresentationStatus }) {
  const tone =
    status === "verificado"
      ? "border-emerald-700 text-emerald-800"
      : status === "aproximado"
        ? "border-amber-600 text-amber-800"
        : "border-red-700 text-red-800";
  return (
    <span className={`inline-block border px-1.5 py-0.5 text-[11px] ${tone}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export type ComparablePiece = GarmentPiece & {
  productId: string;
  photo?: string | null | undefined;
};

/**
 * Original vs 3D: à esquerda a fotografia e os dados do produto, à direita a mesma peça sozinha no
 * manequim (com vistas de frente, perfil e costas). O administrador confirma, corrige ou sinaliza.
 */
export function GarmentComparison({
  pieces,
  reviews,
  missingTable,
}: {
  pieces: ComparablePiece[];
  reviews: Record<string, GarmentReview>;
  missingTable: boolean;
}) {
  const [sel, setSel] = useState(pieces[0]?.productId ?? null);
  const piece = pieces.find((p) => p.productId === sel) ?? pieces[0];
  if (!piece)
    return (
      <p className="text-sm text-muted-foreground">Junte peças ao conjunto para as comparar.</p>
    );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1">
        {pieces.map((p) => {
          const solo = dressMannequin([p]).outfit;
          const g = Object.values(solo)[0];
          const st = g ? finalStatus(g.match.status, reviews[p.productId]) : "precisa_revisao";
          return (
            <button
              key={p.productId}
              type="button"
              onClick={() => setSel(p.productId)}
              className={`flex items-center gap-2 border px-2 py-1 text-left text-xs ${p.productId === piece.productId ? "border-foreground" : ""}`}
            >
              <span className="max-w-[10rem] truncate">{p.title}</span>
              <StatusBadge status={st} />
            </button>
          );
        })}
      </div>
      <PieceCompare
        key={piece.productId}
        piece={piece}
        review={reviews[piece.productId] ?? null}
        missingTable={missingTable}
      />
    </div>
  );
}

function PieceCompare({
  piece,
  review,
  missingTable,
}: {
  piece: ComparablePiece;
  review: GarmentReview | null;
  missingTable: boolean;
}) {
  const save = useSaveGarmentReview();
  const [kind, setKind] = useState<GarmentKind | "">(review?.kind ?? "");
  const [fit, setFit] = useState<Fit | "">(review?.fit ?? "");
  const [material, setMaterial] = useState<Material | "">(review?.material ?? "");
  const [flags, setFlags] = useState<Flag[]>(review?.flags ?? []);
  const [note, setNote] = useState(review?.note ?? "");
  useEffect(() => {
    setKind(review?.kind ?? "");
    setFit(review?.fit ?? "");
    setMaterial(review?.material ?? "");
    setFlags(review?.flags ?? []);
    setNote(review?.note ?? "");
  }, [review]);

  // A prévia já mostra as correções ainda por guardar.
  const draft: ComparablePiece = {
    ...piece,
    override: { kind: kind || null, fit: fit || null, material: material || null },
  };
  const { outfit } = useMemo(() => dressMannequin([draft]), [JSON.stringify(draft)]); // eslint-disable-line react-hooks/exhaustive-deps
  const g = Object.values(outfit)[0] as Garment | undefined;
  if (!g) return null;
  const p = g.profile;
  const auto = g.match.status;
  const status = finalStatus(auto, review);
  const fits = p.region === "lower" ? LOWER_FITS : UPPER_FITS;

  const submit = (next: RepresentationStatus) => {
    if (next === "verificado" && flags.length) {
      toast.error("Retire as sinalizações antes de marcar como verificado.");
      return;
    }
    save.mutate(
      {
        product_id: piece.productId,
        status: flags.length ? "precisa_revisao" : next,
        kind: kind || null,
        fit: fit || null,
        material: material || null,
        flags,
        note: note.trim() || null,
      },
      {
        onSuccess: () =>
          toast.success(
            next === "verificado" ? "Representação marcada como verificada." : "Revisão guardada.",
          ),
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : "Não foi possível guardar a revisão."),
      },
    );
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="space-y-2">
        <h4 className="text-xs uppercase tracking-wide text-muted-foreground">Produto original</h4>
        <div className="flex aspect-[3/4] items-center justify-center bg-[var(--plate)]">
          {piece.photo || piece.image ? (
            <img
              src={(piece.photo || piece.image)!}
              alt={piece.title}
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <span className="text-sm text-muted-foreground">Sem fotografia</span>
          )}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Nome</dt>
          <dd>{piece.title}</dd>
          <dt className="text-muted-foreground">Categoria</dt>
          <dd>{[piece.category, piece.garment_type].filter(Boolean).join(" › ") || "—"}</dd>
          <dt className="text-muted-foreground">Cor escolhida</dt>
          <dd>{piece.color || "lida da fotografia"}</dd>
          <dt className="text-muted-foreground">Material</dt>
          <dd>
            {p.materials.length ? p.materials.map((m) => MATERIAL_LABEL[m]).join(" + ") : "—"}{" "}
            <span className="text-xs text-muted-foreground">
              ({SOURCE_LABEL[p.materialSource]})
            </span>
          </dd>
        </dl>
      </section>
      <section className="space-y-2">
        <h4 className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
          Representação 3D <StatusBadge status={status} />
        </h4>
        <Mannequin3DPreview outfit={outfit} compact />
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Tipo</dt>
          <dd>
            {KIND_LABEL[p.kind]}{" "}
            <span className="text-xs text-muted-foreground">
              ({Math.round(p.confidence * 100)}% de confiança)
            </span>
          </dd>
          <dt className="text-muted-foreground">Molde</dt>
          <dd>{g.match.template.label}</dd>
          <dt className="text-muted-foreground">Corte</dt>
          <dd>
            {FIT_LABEL[g.fit]}
            {p.fitEstimated && <span className="text-xs text-muted-foreground"> (estimado)</span>}
          </dd>
          <dt className="text-muted-foreground">Detalhes</dt>
          <dd>{g.match.template.details.join(", ") || "—"}</dd>
        </dl>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Porquê este resultado</summary>
          <ul className="mt-1 list-disc pl-4">
            {p.evidence.map((e) => (
              <li key={e}>{e}</li>
            ))}
            {g.match.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </details>
      </section>
      <section className="space-y-2 md:col-span-2">
        <h4 className="text-xs uppercase tracking-wide text-muted-foreground">Revisão</h4>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-sm">
            Tipo de peça
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as GarmentKind | "")}
              className="mt-1 h-9 w-full border bg-card px-2"
            >
              <option value="">
                Automático ({KIND_LABEL[profileFor({ ...piece, override: null }).kind]})
              </option>
              {(Object.keys(KIND_LABEL) as GarmentKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Corte
            <select
              value={fit}
              onChange={(e) => setFit(e.target.value as Fit | "")}
              className="mt-1 h-9 w-full border bg-card px-2"
            >
              <option value="">Automático</option>
              {fits.map((f) => (
                <option key={f} value={f}>
                  {FIT_LABEL[f]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Material confirmado
            <select
              value={material}
              onChange={(e) => setMaterial(e.target.value as Material | "")}
              className="mt-1 h-9 w-full border bg-card px-2"
            >
              <option value="">Automático</option>
              {(Object.keys(MATERIAL_LABEL) as Material[]).map((m) => (
                <option key={m} value={m}>
                  {MATERIAL_LABEL[m]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <legend className="mb-1 text-muted-foreground">Sinalizar problema</legend>
          {(Object.keys(FLAGS) as Flag[]).map((f) => (
            <label key={f} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={flags.includes(f)}
                onChange={(e) =>
                  setFlags((cur) => (e.target.checked ? [...cur, f] : cur.filter((x) => x !== f)))
                }
              />
              {FLAGS[f]}
            </label>
          ))}
        </fieldset>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Nota (opcional): o que não corresponde ao produto"
          className="min-h-16 w-full border bg-card p-2 text-sm"
        />
        {missingTable && (
          <p className="text-xs text-red-800">
            As revisões ainda não podem ser guardadas: falta aplicar a migração garment_reviews. A
            prévia acima já mostra as correções.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={save.isPending || missingTable}
            onClick={() => submit(flags.length ? "precisa_revisao" : auto)}
          >
            Guardar revisão
          </Button>
          <Button
            size="sm"
            disabled={save.isPending || missingTable || flags.length > 0}
            onClick={() => submit("verificado")}
          >
            Marcar como verificado
          </Button>
        </div>
      </section>
    </div>
  );
}
