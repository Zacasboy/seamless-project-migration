// Correspondência entre as opções da loja (cor e tamanho, traduzidas) e as variantes do fornecedor.
// É a mesma regra para mostrar disponibilidade e para aceitar encomendas.
import { normalizeColors } from "./agents/rules";

export const canon = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\s_\-–—/]+/g, " ")
    .trim();

/** Nomes dados à mão na loja que nenhuma tradução automática liga ao original. */
const ALIASES: Record<string, string> = {
  "blue grey": "azul acinzentado",
  "grey black": "preto acinzentado",
  "ceu azul": "azul ceu",
  "lake blue": "azul lago",
};

/** Nomes por que uma cor pode ser conhecida: original, sem códigos e traduzida. */
function colorKeys(raw: string): Set<string> {
  const bare = raw
    .replace(/\b(?=[A-Z\d]*\d)[A-Z\d]{3,}\s*-\s*/gi, "") // "PSM8502-Apricot" → "Apricot"
    .replace(/\s*\b(colou?r|cor)\b\s*/gi, " ") // "Apricot color" → "Apricot"
    .trim();
  const keys = [raw, bare];
  for (const c of [raw, bare]) if (c) keys.push(...normalizeColors([c], "pt"));
  const names = keys.map(canon).filter(Boolean);
  return new Set([...names, ...names.flatMap((n) => ALIASES[n] ?? [])]);
}

const overlaps = (a: Set<string>, b: Set<string>) => [...a].some((x) => b.has(x));

/**
 * Para cada cor da loja, as cores do fornecedor que lhe correspondem. Quando sobra exatamente uma
 * de cada lado (ex.: "Cru" e "off-white"), são a mesma. Lista vazia = sem correspondência.
 */
export function matchColors(options: string[], supplierColors: (string | null)[]) {
  const raws = [...new Set(supplierColors.filter((c): c is string => !!c?.trim()))];
  const rawKeys = new Map(raws.map((r) => [r, colorKeys(r)]));
  const out = new Map<string, string[]>();
  for (const o of options) {
    const keys = colorKeys(o);
    // Uma cor do fornecedor com o nome exato de outra opção da loja pertence a essa opção.
    const taken = (r: string) =>
      canon(r) !== canon(o) && options.some((x) => canon(x) === canon(r));
    out.set(
      o,
      raws.filter((r) => overlaps(keys, rawKeys.get(r)!) && !taken(r)),
    );
  }
  const used = new Set([...out.values()].flat());
  const freeOptions = [...out].filter(([, r]) => r.length === 0).map(([o]) => o);
  const freeRaws = raws.filter((r) => !used.has(r));
  if (freeOptions.length === 1 && freeRaws.length === 1) out.set(freeOptions[0]!, freeRaws);
  return out;
}

type Options = { size_options?: string[] | null; color_options?: string[] | null };
type Variant = { id: string; size: string | null; color: string | null };

/** Variantes do fornecedor que correspondem ao tamanho e à cor escolhidos na loja. */
export function variantsFor<V extends Variant>(
  product: Options,
  variants: V[],
  wanted: { size?: string | null | undefined; color?: string | null | undefined },
): V[] {
  let pool = variants;
  if (wanted.size) pool = pool.filter((v) => canon(v.size) === canon(wanted.size));
  if (wanted.color) {
    const options = product.color_options ?? [];
    const known = options.find((o) => canon(o) === canon(wanted.color));
    const map = matchColors(
      known ? options : [...options, wanted.color],
      variants.map((v) => v.color),
    );
    const raws = new Set(map.get(known ?? wanted.color) ?? []);
    pool = pool.filter((v) => v.color !== null && raws.has(v.color));
  }
  return pool;
}

/** Cores e tamanhos à venda na loja que não existem em nenhuma variante do fornecedor. */
export function unmatchedOptions(product: Options, variants: Variant[]) {
  const sizes = new Set(variants.map((v) => canon(v.size)));
  return {
    sizes: (product.size_options ?? []).filter((s) => !sizes.has(canon(s))),
    colors: [
      ...matchColors(
        product.color_options ?? [],
        variants.map((v) => v.color),
      ),
    ]
      .filter(([, raws]) => raws.length === 0)
      .map(([o]) => o),
  };
}
