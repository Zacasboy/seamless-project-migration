// Guia de tamanhos da página de produto.
//
// 1. Tabela do fornecedor: lida da descrição importada (AliExpress/CJ trazem a tabela em texto
//    em vários formatos). Só se mostra quando a leitura é coerente.
// 2. Tabela de referência: médias de equivalência EU / EUA / China com medidas do corpo em cm,
//    escolhida pelo tipo de peça e pelo público (homem/mulher).
// Tudo é calculado no navegador a partir de colunas que a loja já lê (sem base de dados nova).

export type SizeKind = "tops" | "bottoms" | "shoes";

export type SupplierChart = {
  /** Nome de cada coluna de medida (em cm, ou o sistema de tamanhos no caso do calçado). */
  columns: string[];
  rows: { size: string; values: (number | null)[] }[];
  /** true quando as colunas são medidas em cm (convertíveis para polegadas). */
  metric: boolean[];
};

export type ReferenceChart = {
  kind: SizeKind;
  title: string;
  columns: { label: string; metric?: boolean }[];
  /** Valores por linha; uma medida em cm é [mín, máx] ou um número. */
  rows: { key: string; cells: (string | number | [number, number])[]; china?: string[] }[];
  howTo: string[];
};

type ProductLike = {
  category?: string | null;
  garment_type?: string | null;
  gender?: string | null;
  description?: string | null;
  size_options?: string[] | null;
};

// ---------------------------------------------------------------- tamanhos

const LETTERS = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL", "6XL", "7XL", "8XL"];

/** "Asian XL Label 41" → "XL"; "2XL"/"XXXL" → "XXL"/"3XL"; números ficam iguais. */
export function normalizeSize(raw: string): string {
  let s = raw.trim().toUpperCase().replace(/\s+/g, " ");
  const asian = s.match(/^ASIAN\s+(\S+)/);
  if (asian) s = asian[1]!;
  s = s.replace(/^(\d+(?:[.,]\d+)?)\s*(EU|EUR)?$/, "$1").replace(",", ".");
  const xs = s.match(/^(X+)L$/);
  if (xs) {
    const n = xs[1]!.length;
    return n === 1 ? "XL" : n === 2 ? "XXL" : `${n}XL`;
  }
  const nxl = s.match(/^(\d)XL$/);
  if (nxl) return nxl[1] === "2" ? "XXL" : `${nxl[1]}XL`;
  const nxs = s.match(/^(X+)S$/);
  if (nxs) return nxs[1]!.length === 1 ? "XS" : "XXS";
  return s;
}

const letterIndex = (s: string) => LETTERS.indexOf(normalizeSize(s));

// ---------------------------------------------------------------- tipo de peça

export function sizeKind(p: ProductLike): SizeKind | null {
  const cat = (p.category ?? "").toLowerCase();
  const sub = (p.garment_type ?? "").toLowerCase();
  if (cat === "calçado") return "shoes";
  if (cat === "calças" || sub === "saias") return "bottoms";
  if (["camisas", "camisolas", "casacos", "vestidos", "coordenados"].includes(cat)) return "tops";
  // Sem categoria conhecida: decide pelos tamanhos à venda.
  const sizes = (p.size_options ?? []).map(normalizeSize);
  if (sizes.length && sizes.every((s) => LETTERS.includes(s))) return "tops";
  return null;
}

/** A descrição ou os tamanhos indicam tamanhos asiáticos (vestem 1 a 2 tamanhos abaixo). */
export function hasAsianSizing(p: ProductLike): boolean {
  const text = `${p.description ?? ""} ${(p.size_options ?? []).join(" ")}`;
  return /asi[aá]tic|\basian\b|\basia size|padr[aã]o da [aá]sia|tamanho chin[eê]s|chinese size|menor(es)? que o?s? tamanhos? (dos )?(eua|europeu|ue)|smaller than (the )?(european|us|eu)/i.test(
    text,
  );
}

// ---------------------------------------------------------------- tabela do fornecedor

const MEASURES: [RegExp, string][] = [
  [/^(comprimento da manga|sleeve length|manga|sleeve)/i, "Manga"],
  [/^(largura dos ombros|largura do ombro|shoulder width|ombros?|shoulders?)/i, "Ombros"],
  [/^(busto|peito|bust|chest)/i, "Peito"],
  [/^(cintura|waist)/i, "Cintura"],
  [/^(anca|quadril|hips?)/i, "Anca"],
  [/^(coxa|thigh)/i, "Coxa"],
  [/^(comprimento|length)/i, "Comprimento"],
];
const MEASURE_RE =
  /comprimento da manga|sleeve length|largura dos ombros|largura do ombro|shoulder width|ombros?|shoulders?|busto|peito|bust|chest|cintura|waist|anca|quadril|hips?|coxa|thigh|comprimento|length|manga|sleeve/gi;

const measureName = (w: string) => MEASURES.find(([re]) => re.test(w))?.[1] ?? null;

const SIZE_TOKEN = /^(XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|XXXXL|[2-8]XL)$/i;
const NUM = /^\d+(?:[.,]\d+)?$/;
const num = (s: string) => Number(s.replace(",", "."));

/** Formato das descrições revistas: «Medidas (peito / comprimento): S – 98 / 66 cm M – 100 / 67 cm …». */
function parseSlashes(text: string): SupplierChart | null {
  const head = text.match(/medidas\s*\(([^)]+)\)\s*:/i);
  if (!head) return null;
  const columns = head[1]!.split("/").map((w) => measureName(w.trim()));
  if (columns.length === 0 || columns.some((c) => !c)) return null;
  const n = columns.length;
  const value = String.raw`(\d+(?:[.,]\d+)?)`;
  const row = new RegExp(
    String.raw`^\s*(XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|XXXXL|[2-8]XL|\d{2}(?:[.,]5)?)\s*[–—:-]\s*` +
      Array(n)
        .fill(value)
        .join(String.raw`\s*/\s*`) +
      String.raw`\s*(?:cm)?`,
    "i",
  );
  const rows: SupplierChart["rows"] = [];
  let tail = text.slice(head.index! + head[0].length);
  for (let m = tail.match(row); m; m = tail.match(row)) {
    rows.push({ size: normalizeSize(m[1]!), values: m.slice(2, 2 + n).map((v) => num(v!)) });
    tail = tail.slice(m[0].length);
  }
  if (rows.length < 2 || rows.some((r) => r.values.some((v) => v === null || v < 5 || v > 220)))
    return null;
  return { columns: columns as string[], rows, metric: columns.map(() => true) };
}

/** Formato «Tamanho Busto (cm) Manga (cm) Comprimento (cm) S 98 25 66 M 100 25 67 …». */
function parseRows(text: string): SupplierChart | null {
  const tokens = text.split(/\s+/).filter(Boolean);
  type Row = { at: number; size: string; values: number[] };
  const rows: Row[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!.replace(/[:]$/, "");
    if (!SIZE_TOKEN.test(t)) continue;
    const values: number[] = [];
    let j = i + 1;
    while (j < tokens.length && NUM.test(tokens[j]!)) values.push(num(tokens[j++]!));
    if (values.length) rows.push({ at: i, size: normalizeSize(t), values });
  }
  // Maior bloco de linhas seguidas com o mesmo número de valores.
  let best: Row[] = [];
  for (let i = 0; i < rows.length;) {
    let j = i + 1;
    while (j < rows.length && rows[j]!.values.length === rows[i]!.values.length) j++;
    const block = rows.slice(i, j);
    if (block.length > best.length) best = block;
    i = j;
  }
  if (best.length < 2) return null;
  const n = best[0]!.values.length;
  if (new Set(best.map((r) => r.size)).size !== best.length) return null;
  if (best.some((r) => r.values.some((v) => v < 5 || v > 220))) return null;

  // Cabeçalho: medidas entre a última palavra «tamanho/size» e a primeira linha.
  const before = tokens.slice(Math.max(0, best[0]!.at - 30), best[0]!.at).join(" ");
  const start = Math.max(
    before.toLowerCase().lastIndexOf("tamanho"),
    before.toLowerCase().lastIndexOf("size"),
  );
  const header = before.slice(Math.max(0, start));
  const names = (header.match(MEASURE_RE) ?? []).map(measureName).filter((x): x is string => !!x);
  if (names.length < n) return null; // sem nomes não se percebe o que é cada número
  const columns = names.slice(0, n); // ex.: cm e polegadas lado a lado → fica só a parte em cm
  return {
    columns,
    rows: best.map((r) => ({ size: r.size, values: r.values })),
    metric: columns.map(() => true),
  };
}

/** Formato «S: Busto 98, comprimento 65, largura dos ombros 40, comprimento da manga 57. M: …». */
function parseLabelled(text: string): SupplierChart | null {
  const re = /(?:^|[\s.;])(XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|XXXXL|[2-8]XL)\s*:\s*/gi;
  const marks = [...text.matchAll(re)];
  const rows: { size: string; m: Map<string, number> }[] = [];
  for (let k = 0; k < marks.length; k++) {
    const from = marks[k]!.index! + marks[k]![0].length;
    const to = k + 1 < marks.length ? marks[k + 1]!.index! : Math.min(text.length, from + 200);
    const seg = text.slice(from, to);
    const m = new Map<string, number>();
    const pair = new RegExp(
      `(${MEASURE_RE.source})\\s*(?:\\(cm\\))?\\s*:?\\s*(\\d+(?:[.,]\\d+)?)`,
      "gi",
    );
    for (const x of seg.matchAll(pair)) {
      const name = measureName(x[1]!);
      if (name && !m.has(name)) m.set(name, num(x[2]!));
    }
    if (m.size >= 1) rows.push({ size: normalizeSize(marks[k]![1]!), m });
  }
  if (rows.length < 2) return null;
  const columns = [...rows[0]!.m.keys()];
  if (rows.some((r) => [...r.m.values()].some((v) => v < 5 || v > 220))) return null;
  return {
    columns,
    rows: rows.map((r) => ({ size: r.size, values: columns.map((c) => r.m.get(c) ?? null) })),
    metric: columns.map(() => true),
  };
}

/** Calçado em séries: «size(CM) 35 36 37 … EUR 35 36 37 … USA 5 6 6.5 … Foot length (CM) 22.5 23 …». */
function parseSeries(text: string): SupplierChart | null {
  const re = /([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ()/ ]{0,30}?)\s*((?:\d+(?:[.,]\d+)?\s+){3,}\d+(?:[.,]\d+)?)/g;
  const series = [...text.matchAll(re)].map((m) => ({
    label: m[1]!.trim(),
    values: m[2]!.trim().split(/\s+/).map(num),
  }));
  const label = (l: string): { name: string; metric: boolean } | null => {
    if (/foot length|comprimento do p[eé]|comprimento \(cm\)|insole|palmilha/i.test(l))
      return { name: "Comprimento do pé", metric: true };
    if (/foot width|largura/i.test(l)) return { name: "Largura do pé", metric: true };
    if (/\beur?\b|europ/i.test(l)) return { name: "EU", metric: false };
    if (/\busa?\b|eua/i.test(l)) return { name: "EUA", metric: false };
    if (/\buk\b/i.test(l)) return { name: "UK", metric: false };
    if (/\b(cn|china)\b/i.test(l)) return { name: "China", metric: false };
    if (/size|tamanho/i.test(l)) return { name: "Tamanho", metric: false };
    return null;
  };
  for (let i = 0; i < series.length; i++) {
    const n = series[i]!.values.length;
    const group = [];
    for (let j = i; j < series.length && series[j]!.values.length === n; j++) {
      const l = label(series[j]!.label);
      if (!l) break;
      group.push({ ...l, values: series[j]!.values });
    }
    if (group.length < 2 || !group.some((g) => g.metric)) continue;
    // A primeira série é o tamanho escolhido na loja; as outras são colunas.
    const [key, ...rest] = group;
    return {
      columns: rest.map((g) => g.name),
      metric: rest.map((g) => g.metric),
      rows: key!.values.map((v, k) => ({
        size: String(v),
        values: rest.map((g) => g.values[k] ?? null),
      })),
    };
  }
  return null;
}

export function supplierChart(p: ProductLike): SupplierChart | null {
  const text = (p.description ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return sizeKind(p) === "shoes"
    ? (parseSlashes(text) ?? parseSeries(text))
    : (parseSlashes(text) ?? parseLabelled(text) ?? parseRows(text));
}

// ---------------------------------------------------------------- tabelas de referência

// Médias de tabelas de marcas europeias, americanas e da norma chinesa GB/T 1335.
// Medidas do corpo (não da peça), em cm.
const MEN_TOPS: [string, number, number, [number, number], [number, number]][] = [
  // tamanho, EU, EUA, peito, cintura
  ["XS", 44, 34, [84, 88], [70, 74]],
  ["S", 46, 36, [88, 92], [74, 78]],
  ["M", 48, 38, [92, 96], [78, 82]],
  ["L", 50, 40, [96, 100], [82, 86]],
  ["XL", 52, 42, [100, 104], [86, 90]],
  ["XXL", 54, 44, [104, 110], [90, 96]],
  ["3XL", 56, 46, [110, 116], [96, 102]],
  ["4XL", 58, 48, [116, 122], [102, 108]],
];
const MEN_TOPS_CN = [
  "160/80A",
  "165/84A",
  "170/88A",
  "175/92A",
  "180/96A",
  "185/100A",
  "190/104A",
  "195/108A",
];

const WOMEN: [string, number, number, [number, number], [number, number], [number, number]][] = [
  // tamanho, EU, EUA, peito, cintura, anca
  ["XS", 34, 2, [80, 84], [62, 66], [86, 90]],
  ["S", 36, 4, [84, 88], [66, 70], [90, 94]],
  ["M", 38, 6, [88, 92], [70, 74], [94, 98]],
  ["L", 40, 8, [92, 96], [74, 78], [98, 102]],
  ["XL", 42, 10, [96, 100], [78, 82], [102, 106]],
  ["XXL", 44, 12, [100, 106], [82, 88], [106, 112]],
  ["3XL", 46, 14, [106, 112], [88, 94], [112, 118]],
];
const WOMEN_TOPS_CN = [
  "155/80A",
  "160/84A",
  "165/88A",
  "170/92A",
  "175/96A",
  "180/100A",
  "185/104A",
];
const WOMEN_BOTTOMS_CN = [
  "155/62A",
  "160/66A",
  "165/70A",
  "170/74A",
  "175/78A",
  "180/82A",
  "185/86A",
];

const MEN_BOTTOMS: [string, number, string, [number, number], [number, number]][] = [
  // tamanho, EU, EUA (cintura em polegadas), cintura, anca
  ["XS", 44, "W28", [71, 74], [86, 89]],
  ["S", 46, "W30", [76, 79], [90, 93]],
  ["M", 48, "W32", [81, 84], [94, 97]],
  ["L", 50, "W34", [86, 89], [98, 101]],
  ["XL", 52, "W36", [91, 94], [102, 105]],
  ["XXL", 54, "W38", [96, 99], [106, 109]],
  ["3XL", 56, "W40", [101, 104], [110, 113]],
  ["4XL", 58, "W42", [106, 109], [114, 117]],
];
const MEN_BOTTOMS_CN = [
  "160/68A",
  "165/72A",
  "170/76A",
  "175/80A",
  "180/84A",
  "185/88A",
  "190/92A",
  "195/96A",
];

// EU, EUA homem, EUA mulher, China (mm), comprimento do pé (cm)
const SHOES: [number, number, number, number, number][] = [
  [35, 3, 4.5, 220, 22],
  [36, 4, 5.5, 230, 23],
  [37, 4.5, 6, 235, 23.5],
  [38, 5.5, 7, 240, 24],
  [39, 6.5, 8, 245, 24.5],
  [40, 7, 8.5, 250, 25],
  [41, 8, 9.5, 260, 26],
  [42, 8.5, 10, 265, 26.5],
  [43, 9.5, 11, 275, 27.5],
  [44, 10, 11.5, 280, 28],
  [45, 11, 12.5, 290, 29],
  [46, 12, 13.5, 300, 30],
  [47, 12.5, 14, 305, 30.5],
  [48, 13.5, 15, 315, 31.5],
];

/** Etiqueta asiática habitual para um tamanho europeu: 1 a 2 letras acima. */
export function asianLabels(size: string): string[] {
  const i = letterIndex(size);
  if (i < 0) return [];
  return [LETTERS[i + 1], LETTERS[i + 2]].filter((x): x is string => !!x);
}

const HOW_TO_BODY = [
  "Peito: à volta da parte mais larga do peito, por baixo dos braços.",
  "Cintura: à volta da cintura natural, sem apertar a fita.",
  "Anca: à volta da parte mais larga da anca, com os pés juntos.",
];

export function referenceChart(p: ProductLike): ReferenceChart | null {
  const kind = sizeKind(p);
  if (!kind) return null;
  const woman = p.gender === "mulher";
  const sizes = (p.size_options ?? []).map(normalizeSize);

  if (kind === "shoes") {
    return {
      kind,
      title: "Equivalências de calçado",
      columns: [
        { label: "EU" },
        { label: "EUA homem" },
        { label: "EUA mulher" },
        { label: "China (mm)" },
        { label: "Pé", metric: true },
      ],
      rows: SHOES.map(([eu, usm, usw, cn, foot]) => ({
        key: String(eu),
        cells: [eu, usm, usw, cn, foot],
      })),
      howTo: [
        "Ao fim do dia, ponha o pé numa folha, com o calcanhar encostado à parede.",
        "Marque a ponta do dedo mais comprido e meça do calcanhar até à marca.",
        "Entre dois tamanhos, escolha o maior.",
      ],
    };
  }

  // Calças com tamanhos de cintura (28, 30, 32…): a cintura em cm sai da própria polegada.
  const waistSizes = sizes.filter((s) => /^\d{2}$/.test(s) && +s >= 24 && +s <= 46);
  if (
    kind === "bottoms" &&
    !woman &&
    waistSizes.length >= 2 &&
    waistSizes.length === sizes.length
  ) {
    return {
      kind,
      title: "Tamanhos de cintura",
      columns: [{ label: "EUA (cintura)" }, { label: "EU" }, { label: "Cintura", metric: true }],
      rows: waistSizes.map((w) => {
        const n = +w;
        const eu = MEN_BOTTOMS.reduce((a, r) =>
          Math.abs(+r[2].slice(1) - n) < Math.abs(+a[2].slice(1) - n) ? r : a,
        );
        return { key: w, cells: [`W${n}`, eu[1], Math.round(n * 2.54)] };
      }),
      howTo: [HOW_TO_BODY[1]!, HOW_TO_BODY[2]!],
    };
  }

  if (woman) {
    const bottoms = kind === "bottoms";
    return {
      kind,
      title: bottoms
        ? "Equivalências de calças e saias (mulher)"
        : "Equivalências de tamanhos (mulher)",
      columns: [
        { label: "Tamanho" },
        { label: "EU" },
        { label: "EUA" },
        { label: "China" },
        { label: "Peito", metric: true },
        { label: "Cintura", metric: true },
        { label: "Anca", metric: true },
      ],
      rows: WOMEN.map(([s, eu, us, chest, waist, hip], i) => ({
        key: s,
        cells: [s, eu, us, (bottoms ? WOMEN_BOTTOMS_CN : WOMEN_TOPS_CN)[i]!, chest, waist, hip],
        china: asianLabels(s),
      })),
      howTo: HOW_TO_BODY,
    };
  }

  if (kind === "bottoms") {
    return {
      kind,
      title: "Equivalências de calças (homem)",
      columns: [
        { label: "Tamanho" },
        { label: "EU" },
        { label: "EUA" },
        { label: "China" },
        { label: "Cintura", metric: true },
        { label: "Anca", metric: true },
      ],
      rows: MEN_BOTTOMS.map(([s, eu, us, waist, hip], i) => ({
        key: s,
        cells: [s, eu, us, MEN_BOTTOMS_CN[i]!, waist, hip],
        china: asianLabels(s),
      })),
      howTo: [HOW_TO_BODY[1]!, HOW_TO_BODY[2]!],
    };
  }

  return {
    kind,
    title: p.gender === "homem" ? "Equivalências de tamanhos (homem)" : "Equivalências de tamanhos",
    columns: [
      { label: "Tamanho" },
      { label: "EU" },
      { label: "EUA" },
      { label: "China" },
      { label: "Peito", metric: true },
      { label: "Cintura", metric: true },
    ],
    rows: MEN_TOPS.map(([s, eu, us, chest, waist], i) => ({
      key: s,
      cells: [s, eu, us, MEN_TOPS_CN[i]!, chest, waist],
      china: asianLabels(s),
    })),
    howTo: [HOW_TO_BODY[0]!, HOW_TO_BODY[1]!],
  };
}

/** Linha da tabela de referência que corresponde ao tamanho escolhido (calçado: o número mais perto). */
export function referenceRowFor(
  chart: ReferenceChart,
  size: string | undefined,
  asian: boolean,
): string[] {
  if (!size) return [];
  const s = normalizeSize(size);
  if (chart.kind === "shoes") {
    const n = Number(s);
    if (!Number.isFinite(n)) return [];
    const near = chart.rows.reduce((a, r) => (Math.abs(+r.key - n) < Math.abs(+a.key - n) ? r : a));
    return Math.abs(+near.key - n) <= 0.5 ? [near.key] : [];
  }
  // Etiqueta asiática: o tamanho escolhido corresponde a 1–2 tamanhos europeus abaixo.
  if (asian) return chart.rows.filter((r) => r.china?.includes(s)).map((r) => r.key);
  return chart.rows.some((r) => r.key === s) ? [s] : [];
}

/** Formata uma medida em cm ou em polegadas. */
export function formatMeasure(v: number | [number, number] | null, unit: "cm" | "in"): string {
  if (v === null) return "—";
  const f = (x: number) =>
    unit === "cm"
      ? x.toLocaleString("pt-PT")
      : (x / 2.54).toLocaleString("pt-PT", { maximumFractionDigits: 1 });
  return Array.isArray(v) ? `${f(v[0])}–${f(v[1])}` : f(v);
}
