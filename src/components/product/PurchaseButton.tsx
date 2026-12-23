import { Check } from "lucide-react";
import type { ProductSelection } from "@/hooks/use-product-selection";
import { cn } from "@/lib/utils";

export function purchaseLabel(s: ProductSelection) {
  if (s.status === "adding") return "A adicionar…";
  if (s.purchase.kind === "sold_out") return "Esgotado";
  if (s.status === "added") return "Adicionado ao carrinho";
  if (s.purchase.kind === "choose")
    return s.purchase.missing === "color" ? "Selecionar cor" : "Selecionar tamanho";
  return "Adicionar ao carrinho";
}

/** Leva o cliente ao atributo que falta escolher. */
export function focusAttribute(root: ParentNode | null | undefined, name: "color" | "size") {
  const el = (root ?? document).querySelector<HTMLElement>(`[data-attribute="${name}"]`);
  el?.focus({ preventScroll: true });
  el?.scrollIntoView?.({ block: "center", behavior: "smooth" });
}

export function PurchaseButton({ s, className }: { s: ProductSelection; className?: string }) {
  const { kind } = s.purchase;
  return (
    <button
      type="button"
      disabled={kind === "sold_out"}
      aria-disabled={s.status === "adding" || undefined}
      onClick={async (e) => {
        const root = e.currentTarget.closest("[data-product-panel]");
        const missing = await s.add();
        if (missing) focusAttribute(root, missing);
      }}
      className={cn(
        "inline-flex h-13 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-7 text-[0.9375rem] font-medium transition-colors duration-200",
        kind === "ready"
          ? "bg-primary text-primary-foreground hover:bg-primary/85"
          : "bg-secondary text-secondary-foreground",
        kind === "choose" && "hover:bg-foreground/15",
        kind === "sold_out" && "cursor-not-allowed text-muted-foreground",
        className,
      )}
    >
      {s.status === "added" && <Check className="size-4" aria-hidden />}
      <span aria-live="polite">{purchaseLabel(s)}</span>
    </button>
  );
}
