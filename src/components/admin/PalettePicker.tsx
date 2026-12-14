import { useState } from "react";
import {
  FAMILY_INFO,
  LOOKS,
  PALETTES,
  familyOf,
  matchingPalettes,
  paletteByName,
  paletteSwatches,
  type Palette,
} from "@/lib/color-palettes";

/** Bolinhas de cor de uma paleta. */
export function Swatches({ palette, size = 14 }: { palette: Palette; size?: number }) {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden>
      {paletteSwatches(palette).map((s) => (
        <span
          key={s.label}
          title={s.label}
          className="inline-block rounded-full border border-black/15"
          style={{ width: size, height: size, background: s.hex }}
        />
      ))}
    </span>
  );
}

/** Bolinha da família de uma cor de produto ("Castanho escuro" → chocolate). */
export function ColorDot({ color, size = 12 }: { color: string; size?: number }) {
  const f = FAMILY_INFO[familyOf(color)];
  return (
    <span
      title={f.label}
      aria-hidden
      className="inline-block shrink-0 rounded-full border border-black/15"
      style={{ width: size, height: size, background: f.hex }}
    />
  );
}

/**
 * Escolha da paleta do conjunto + verificação das cores das peças.
 * Mostra em que paletas as cores atuais cabem e avisa quando nenhuma serve.
 */
export function PaletteField({
  value,
  colors,
  onChange,
}: {
  value: string;
  colors: string[];
  onChange: (name: string) => void;
}) {
  const [guide, setGuide] = useState(false);
  const chosen = paletteByName(value);
  const known = colors.filter((c) => c && familyOf(c) !== "outra");
  // Cores que o guia não reconhece: a verificação fica só parcial.
  const unknown = colors.filter((c) => c && familyOf(c) === "outra");
  const matches = matchingPalettes(colors);
  const fitsChosen = chosen ? matches.includes(chosen) : false;

  return (
    <div className="space-y-2">
      <label htmlFor="o-p" className="text-sm font-medium leading-none">
        Paleta de cores
      </label>
      <div className="flex items-center gap-2">
        <select
          id="o-p"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 min-w-0 flex-1 border bg-card px-3"
        >
          <option value="">Sem paleta</option>
          {value && !chosen && <option value={value}>{value}</option>}
          <optgroup label="Combinações a dois">
            {PALETTES.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} · {p.mood}
              </option>
            ))}
          </optgroup>
          <optgroup label="Paletas de 5 cores">
            {LOOKS.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} · {p.mood}
              </option>
            ))}
          </optgroup>
        </select>
        {chosen && <Swatches palette={chosen} size={18} />}
      </div>

      {known.length >= 2 && (
        <div className="text-xs" role="status">
          {chosen && fitsChosen && !unknown.length && (
            <p className="text-emerald-700">As cores das peças combinam com «{chosen.name}».</p>
          )}
          {chosen && fitsChosen && unknown.length > 0 && (
            <p className="text-amber-700">
              As cores reconhecidas combinam com «{chosen.name}», mas não sei verificar:{" "}
              {unknown.join(", ")}. Confirme essas peças a olho.
            </p>
          )}
          {chosen && !fitsChosen && (
            <p className="text-amber-700">
              As cores das peças ({known.join(", ")}) não seguem «{chosen.name}». Troque a cor de
              uma peça ou escolha outra paleta.
            </p>
          )}
          {!chosen && matches.length === 0 && (
            <p className="text-amber-700">
              Estas cores ({known.join(", ")}) não estão em nenhuma paleta do guia.
            </p>
          )}
          {matches.length > 0 && (!chosen || !fitsChosen) && (
            <div className="mt-1 flex flex-wrap gap-1.5">
              <span className="text-muted-foreground">Combina com:</span>
              {matches.slice(0, 6).map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => onChange(p.name)}
                  className="inline-flex items-center gap-1 border px-2 py-0.5 hover:bg-[var(--plate)]"
                >
                  <Swatches palette={p} size={10} /> {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        className="text-xs underline"
        onClick={() => setGuide((g) => !g)}
        aria-expanded={guide}
      >
        {guide ? "Esconder o guia de cores" : "Ver o guia de cores"}
      </button>
      {guide && <PaletteGuide value={value} onPick={onChange} />}
    </div>
  );
}

/** Todas as paletas, com amostras, para escolher com um clique. */
export function PaletteGuide({
  value,
  onPick,
}: {
  value?: string;
  onPick: (name: string) => void;
}) {
  const group = (title: string, list: Palette[]) => (
    <div>
      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <ul className="grid gap-1 sm:grid-cols-2">
        {list.map((p) => (
          <li key={p.name}>
            <button
              type="button"
              onClick={() => onPick(p.name)}
              aria-pressed={value === p.name}
              className={`flex w-full items-center gap-2 border px-2 py-1 text-left text-xs ${value === p.name ? "bg-[var(--plate)]" : ""}`}
            >
              <Swatches palette={p} size={12} />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="text-muted-foreground">{p.mood}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className="max-h-72 space-y-3 overflow-auto border p-2">
      {group("Combinações a dois", PALETTES)}
      {group("Paletas de 5 cores", LOOKS)}
    </div>
  );
}
