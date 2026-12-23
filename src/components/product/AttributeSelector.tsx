import { useId, type ReactNode } from "react";
import type { OptionState } from "@/lib/variants";
import { stateHint } from "./ColorSelector";
import { cn } from "@/lib/utils";

/**
 * Grelha de botões para um atributo do produto (hoje o tamanho). As opções vêm do produto; o estado
 * de cada uma depende do que já foi escolhido.
 */
export function AttributeSelector({
  name,
  label,
  options,
  value,
  stateOf,
  onPick,
  placeholder,
  missingIn,
  error,
  notice,
  aside,
}: {
  name: string;
  label: string;
  options: string[];
  value: string | undefined;
  stateOf: (option: string) => OptionState;
  onPick: (option: string) => void;
  placeholder: string;
  /** Onde a combinação não existe, ex.: " em Verde". */
  missingIn?: string;
  error?: string | undefined;
  notice?: string;
  aside?: ReactNode;
}) {
  const id = useId();
  if (!options.length) return null;
  const long = options.some((o) => o.length > 6);
  return (
    <fieldset
      aria-describedby={error ? `${id}-erro` : undefined}
      data-attribute={name}
      tabIndex={-1}
      className="outline-none"
    >
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p aria-hidden className="text-sm text-muted-foreground">
          {label}: <span className="font-medium text-foreground">{value ?? placeholder}</span>
        </p>
        {aside}
      </div>
      <div
        // Outra cor, outros tamanhos: a grelha volta a entrar em cadeia.
        key={missingIn}
        className={cn("cascade-fast mt-3 grid gap-2", long ? "grid-cols-2" : "grid-cols-4")}
      >
        {options.map((o) => {
          const st = stateOf(o);
          const off = st === "sold_out" || st === "missing";
          const on = value === o;
          return (
            <button
              key={o}
              type="button"
              disabled={off}
              aria-pressed={on}
              aria-label={`${o}${stateHint(st, missingIn)}`}
              onClick={() => onPick(o)}
              className={cn(
                "num relative h-11 rounded-md border px-2 text-sm transition-colors duration-200",
                on
                  ? "border-foreground bg-foreground font-medium text-background"
                  : "border-border bg-card hover:border-foreground",
                off && "option-off",
              )}
            >
              {o}
            </button>
          );
        })}
      </div>
      <p role="status" className={cn("text-sm text-muted-foreground", notice && "mt-2")}>
        {notice}
      </p>
      {error && (
        <p id={`${id}-erro`} role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
