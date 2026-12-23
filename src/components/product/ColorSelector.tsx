import { useId } from "react";
import { FAMILY_INFO, familyOf } from "@/lib/color-palettes";
import { photoOfColor, type OptionState } from "@/lib/variants";
import type { ProductSelection } from "@/hooks/use-product-selection";
import { cn } from "@/lib/utils";
import { SwapText } from "./SwapText";
import { Thumb } from "./Thumb";

/** Acima disto, e sem fotografias, uma lista é mais fácil de usar do que dezenas de botões. */
const COMPACT_FROM = 13;

export const stateHint = (s: OptionState, where = "") =>
  s === "sold_out" ? " (esgotado)" : s === "missing" ? ` (não existe${where})` : "";

/**
 * Cores do produto. Com fotografias por cor, cada opção é uma miniatura real; sem elas, uma amostra
 * com o nome. A amostra é aproximada (pela família da cor), por isso o nome aparece sempre.
 */
export function ColorSelector({ s }: { s: ProductSelection }) {
  const id = useId();
  const colors = s.product.color_options ?? [];
  if (!colors.length) return null;
  const error = s.error?.on === "color" ? s.error.text : "";
  const visual = colors.some((c) => photoOfColor(s.photos, c));
  const swatch = (c: string) => {
    const f = familyOf(c);
    return f === "outra" ? null : FAMILY_INFO[f].hex;
  };

  return (
    <fieldset
      aria-describedby={error ? `${id}-erro` : undefined}
      data-attribute="color"
      tabIndex={-1}
      className="outline-none"
    >
      <legend className="text-sm text-muted-foreground">
        Cor:{" "}
        <span className="font-medium text-foreground">
          <span className="sr-only">{s.color ?? "escolha uma cor"}</span>
          <SwapText text={s.color ?? "escolha uma cor"} />
        </span>
      </legend>
      {!visual && colors.length >= COMPACT_FROM ? (
        <select
          aria-label="Cor"
          value={s.color ?? ""}
          onChange={(e) => s.pickColor(e.target.value)}
          className="mt-3 h-11 w-full border border-input bg-card px-3 text-sm"
        >
          <option value="" disabled>
            Escolha uma cor
          </option>
          {colors.map((c) => {
            const st = s.colorState(c);
            return (
              <option key={c} value={c} disabled={st === "sold_out" || st === "missing"}>
                {c}
                {stateHint(st)}
              </option>
            );
          })}
        </select>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {colors.map((c) => {
            const st = s.colorState(c);
            const off = st === "sold_out" || st === "missing";
            const on = s.color === c;
            const image = photoOfColor(s.photos, c);
            const hex = swatch(c);
            const dot = hex && (
              <span
                aria-hidden
                className="size-4 shrink-0 rounded-full ring-1 ring-inset ring-foreground/20"
                style={{ background: hex }}
              />
            );
            return (
              <button
                key={c}
                type="button"
                disabled={off}
                aria-pressed={on}
                aria-label={`${c}${stateHint(st)}`}
                title={c}
                onClick={() => s.pickColor(c)}
                className={cn(
                  "group/color relative border bg-card text-left transition-[border-color,box-shadow] duration-200",
                  visual
                    ? "w-[4.75rem] rounded-md p-1"
                    : "flex h-11 items-center gap-2 rounded-full px-4 text-sm",
                  on
                    ? "border-foreground shadow-[inset_0_0_0_1px_var(--foreground)]"
                    : "border-border hover:border-foreground/60",
                  off && "option-off",
                )}
              >
                {visual ? (
                  <>
                    <span className="grid h-16 place-items-center overflow-hidden rounded-sm">
                      {image ? (
                        <Thumb
                          src={image.src}
                          className="h-full w-full object-contain transition-transform duration-200 group-hover/color:scale-105"
                        />
                      ) : (
                        dot
                      )}
                    </span>
                    <span
                      className={cn(
                        "mt-1 block truncate px-0.5 text-center text-[11px]",
                        on && "font-medium",
                      )}
                    >
                      {c}
                    </span>
                  </>
                ) : (
                  <>
                    {dot}
                    <span className={cn(on && "font-medium")}>{c}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      )}
      {error && (
        <p id={`${id}-erro`} role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
