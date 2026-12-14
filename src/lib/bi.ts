// Business Intelligence: análises estratégicas e cálculos sobre os dados da loja. Funções puras.
// Conteúdo de contexto pesquisado a 14 de dezembro de 2026; cada facto tem fonte.

export type Tone = "pass" | "fail" | "warn" | "info" | "none";

export const SOURCES = {
  ecdb: [
    "ECDB, moda online em Portugal",
    "https://ecdb.com/resources/sample-data/market/pt/fashion",
  ],
  marktest: [
    "Marketeer, Barómetro E-commerce 2025",
    "https://marketeer.sapo.pt/quase-70-dos-portugueses-fizeram-compras-online-em-2025/",
  ],
  ine24: [
    "DN, INE compras online 2024",
    "https://www.dn.pt/economia/mulheres-sao-quem-mais-compra-online-vestuario-e-take-away-lideram-consumo-2",
  ],
  eurostat: [
    "ECO, Eurostat 2024",
    "https://eco.sapo.pt/2025/11/28/portugueses-preferem-idas-ao-shopping-pais-esta-abaixo-da-media-da-ue-em-compras-na-internet/",
  ],
  taxa3: [
    "Renascença, taxa de 3 €",
    "https://rr.pt/noticia/pais/2026/07/01/ue-comeca-esta-quarta-feira-a-aplicar-taxa-de-tres-euros-a-encomendas-de-baixo-valor-vindas-de-fora/476593/",
  ],
  espr: [
    "RTP, destruição de roupa",
    "https://www.rtp.pt/noticias/economia/uniao-europeia-proibe-destruicao-de-roupa-nao-vendida-a-partir-de-domingo_n1754095",
  ],
  oe27: ["Forbes Portugal, OE2027", "https://www.forbespt.com/?p=200153"],
  pres: [
    "Executive Digest, presidenciais",
    "https://executivedigest.sapo.pt/presidenciais-resultados-antonio-jose-seguro-eleito-presidente-com-6683-resultados-globais/",
  ],
  ine25: ["INE, população 2025", "https://www.ine.pt/ine_novidades/semin/INEWS66/9/"],
  bdp: [
    "Banco de Portugal, out. 2026",
    "https://www.bportugal.pt/comunicado/comunicado-do-banco-de-portugal-sobre-o-boletim-economico-de-outubro-de-2026",
  ],
  eaa: [
    "Garrigues, DL 82/2022",
    "https://www.garrigues.com/pt/pt-PT/news/primeiro-prazo-do-novo-regime-juridico-da-acessibilidade-termina-em-junho-2025-com-novas",
  ],
  mkt: [
    "Legiscope, marketing eletrónico",
    "https://www.legiscope.com/blog/marketing-eletronico-portugal-prova-oposicao.html",
  ],
} as const satisfies Record<string, readonly [string, string]>;
export type SourceKey = keyof typeof SOURCES;

/* ---------------- Mercado ---------------- */
export const MARKET: { value: string; label: string; src: SourceKey }[] = [
  {
    value: "1 364 M USD",
    label: "Vendas online de moda em Portugal em 2025, a crescer 5 a 10% por ano",
    src: "ecdb",
  },
  {
    value: "15 a 20%",
    label: "Parte das vendas de moda feita online em 2025; previsão de 20 a 25% em 2026",
    src: "ecdb",
  },
  {
    value: "67,9%",
    label: "Portugueses que compraram online em 2025, mais 313 mil do que um ano antes",
    src: "marktest",
  },
  {
    value: "73,1%",
    label: "Compradores online que compraram roupa, calçado ou acessórios em 2024",
    src: "ine24",
  },
];
export const MARKET_NOTES: { text: string; src: SourceKey }[] = [
  {
    text: "Portugal compra menos online do que a UE: 48,5% das pessoas entre 16 e 74 anos em 2024, contra 60,2% na UE.",
    src: "eurostat",
  },
  {
    text: "As maiores lojas de moda online em Portugal em 2025 foram Shein (518 M USD), Temu e AliExpress.",
    src: "ecdb",
  },
  {
    text: "Grande Lisboa (58,7%) e Península de Setúbal (55,9%) são as regiões onde mais se compra online.",
    src: "ine24",
  },
];

/* ---------------- Idade ---------------- */
export const AGE_FACTS: { value: string; label: string; src: SourceKey }[] = [
  {
    value: "75,8%",
    label: "Pessoas entre 25 e 34 anos que compram online, o grupo mais ativo (2024)",
    src: "ine24",
  },
  { value: "77,2%", label: "Compradores online com 15 a 54 anos em 2025", src: "marktest" },
  {
    value: "24,4%",
    label: "Pessoas com mais de 64 anos que já compram online; eram 13,4% em 2022",
    src: "marktest",
  },
  { value: "45,8 anos", label: "Idade mediana da população residente em 2025", src: "ine25" },
];
export type AgeBand = { id: string; label: string; w: number; why: string };
/** Peso inicial de cada faixa etária para a Pallessiani (1 a 5): juízo nosso, editável. */
export const AGE_BANDS: AgeBand[] = [
  {
    id: "18-24",
    label: "18 a 24",
    w: 2,
    why: "Compra muito online mas procura preço baixo; a Shein domina.",
  },
  {
    id: "25-34",
    label: "25 a 34",
    w: 5,
    why: "Grupo que mais compra online; estilo clássico para trabalho e eventos.",
  },
  {
    id: "35-44",
    label: "35 a 44",
    w: 5,
    why: "Poder de compra maior e gosto por peças intemporais.",
  },
  {
    id: "45-54",
    label: "45 a 54",
    w: 3,
    why: "Ainda compra online; valoriza qualidade, trocas fáceis e confiança.",
  },
  {
    id: "55+",
    label: "55 ou mais",
    w: 2,
    why: "Cresce depressa online, mas exige site muito simples e legível.",
  },
];

/* ---------------- Política ---------------- */
export type PolFactor = {
  id: string;
  t: string;
  f: string;
  k: "o" | "t";
  i: number;
  src: SourceKey[];
  a: string;
};
export const POLITICS: PolFactor[] = [
  {
    id: "taxa3",
    t: "Taxa de 3 € em encomendas de fora da UE",
    f: "Desde 1 de julho de 2026, cada categoria de artigo numa encomenda até 150 € vinda de fora da UE paga 3 €, a cargo do vendedor ou importador. Vigora até julho de 2028.",
    k: "t",
    i: 5,
    src: ["taxa3"],
    a: "Incluir 3 € por categoria no custo dos produtos AliExpress e CJ, e preferir fornecedores com armazém na UE.",
  },
  {
    id: "taxa3o",
    t: "A mesma taxa encarece a Shein e a Temu",
    f: "As encomendas baratas das plataformas chinesas ficaram mais caras para o cliente final.",
    k: "o",
    i: 3,
    src: ["taxa3"],
    a: "Comunicar entrega a partir da Europa e preço sem surpresas na alfândega.",
  },
  {
    id: "oe27",
    t: "Orçamento de 2027 aprovado",
    f: "OE2027 aprovado a 24 de novembro de 2026, com abstenção do PS: há estabilidade política para 2027.",
    k: "o",
    i: 2,
    src: ["oe27"],
    a: "Planear 2027 sem risco de crise orçamental.",
  },
  {
    id: "def",
    t: "Défice previsto e pressão na despesa",
    f: "O Governo passou a prever défice de 0,2% do PIB; IVA zero temporário só em bens alimentares.",
    k: "t",
    i: 2,
    src: ["oe27"],
    a: "Não contar com descidas de IVA no vestuário; manter preços com margem.",
  },
  {
    id: "espr",
    t: "Proibição de destruir roupa não vendida",
    f: "Aplica-se a grandes empresas desde julho de 2026 e a médias a partir de julho de 2030.",
    k: "o",
    i: 2,
    src: ["espr"],
    a: "Dropshipping sem stock próprio já cumpre; usar isso como argumento de sustentabilidade.",
  },
  {
    id: "pres",
    t: "Novo Presidente da República",
    f: "António José Seguro eleito em fevereiro de 2026 com 66,83% na segunda volta.",
    k: "o",
    i: 1,
    src: ["pres"],
    a: "Sem efeito direto; acompanhar leis de consumo e trabalho.",
  },
];
export function politicalClimate(over: Record<string, number> = {}) {
  const f = POLITICS.map((p) => ({ ...p, iv: over[p.id] ?? p.i }));
  const o = f.filter((p) => p.k === "o").reduce((t, p) => t + p.iv, 0);
  const th = f.filter((p) => p.k === "t").reduce((t, p) => t + p.iv, 0);
  const sc = o - th;
  const worst = [...f].filter((p) => p.k === "t").sort((a, b) => b.iv - a.iv)[0]!;
  const label = sc > 2 ? "favorável" : sc < -2 ? "desfavorável" : "neutro";
  const tone: Tone = sc > 2 ? "pass" : sc < -2 ? "fail" : "warn";
  return { factors: f, o, th, sc, label, tone, worst };
}

/* ---------------- PESTEL ---------------- */
export type Pestel = {
  id: string;
  d: string;
  t: string;
  f: string;
  i: number;
  p: number;
  k: "o" | "t";
  src: SourceKey[];
  a: string;
};
export const PESTEL: Pestel[] = [
  {
    id: "P1",
    d: "Político",
    t: "Taxa de 3 € por categoria vinda de fora da UE",
    f: "Em vigor de julho de 2026 a julho de 2028, para encomendas até 150 €.",
    i: 5,
    p: 5,
    k: "t",
    src: ["taxa3"],
    a: "Rever margens e fornecedores fora da UE.",
  },
  {
    id: "P2",
    d: "Político",
    t: "Estabilidade com OE2027 aprovado",
    f: "Orçamento aprovado com abstenção do PS.",
    i: 2,
    p: 4,
    k: "o",
    src: ["oe27"],
    a: "Planear o ano sem cenário de duodécimos.",
  },
  {
    id: "E1",
    d: "Económico",
    t: "Inflação ainda acima de 2%",
    f: "BdP projeta inflação de 3,1% em 2026 e 2,4% em 2027; PIB a crescer 2,3% em 2026.",
    i: 3,
    p: 4,
    k: "t",
    src: ["bdp"],
    a: "Destacar valor por peça e conjuntos completos.",
  },
  {
    id: "E2",
    d: "Económico",
    t: "Moda online a crescer",
    f: "Vendas online de moda crescem 5 a 10% por ano e a parte online sobe para 20 a 25% em 2026.",
    i: 4,
    p: 4,
    k: "o",
    src: ["ecdb"],
    a: "Investir em aquisição enquanto o mercado cresce.",
  },
  {
    id: "S1",
    d: "Social",
    t: "Mais compradores online, também mais velhos",
    f: "67,9% compraram online em 2025; acima de 64 anos já são 24,4%.",
    i: 4,
    p: 5,
    k: "o",
    src: ["marktest"],
    a: "Site legível, devoluções claras e atendimento em português.",
  },
  {
    id: "S2",
    d: "Social",
    t: "Roupa é o que mais se compra online",
    f: "73,1% dos compradores online compraram roupa, calçado ou acessórios.",
    i: 4,
    p: 5,
    k: "o",
    src: ["ine24"],
    a: "Moda é categoria de entrada: conquistar a primeira compra.",
  },
  {
    id: "T1",
    d: "Tecnológico",
    t: "IA em imagens de produto",
    f: "Recortes e fotografias com IA baixam o custo de imagem, mas exigem revisão para não alterar a peça.",
    i: 3,
    p: 5,
    k: "o",
    src: [],
    a: "Manter a aprovação manual de cada fotografia.",
  },
  {
    id: "T2",
    d: "Tecnológico",
    t: "Concorrência de plataformas com algoritmos",
    f: "Shein, Temu e AliExpress lideram a moda online em Portugal.",
    i: 4,
    p: 5,
    k: "t",
    src: ["ecdb"],
    a: "Não competir em preço: competir em curadoria e confiança.",
  },
  {
    id: "A1",
    d: "Ambiental",
    t: "Regras contra desperdício têxtil",
    f: "Proibição de destruir roupa não vendida para grandes empresas desde julho de 2026.",
    i: 2,
    p: 4,
    k: "o",
    src: ["espr"],
    a: "Comunicar produção por encomenda e menos stock parado.",
  },
  {
    id: "L1",
    d: "Legal",
    t: "Acessibilidade obrigatória no comércio eletrónico",
    f: "DL 82/2022 aplica-se a serviços de comércio eletrónico desde 28 de junho de 2025; microempresas de serviços estão isentas.",
    i: 3,
    p: 4,
    k: "t",
    src: ["eaa"],
    a: "Confirmar a dimensão da empresa e testar o site com leitor de ecrã.",
  },
  {
    id: "L2",
    d: "Legal",
    t: "Consentimento para marketing",
    f: "Email e SMS a particulares exigem consentimento prévio, com exceção de clientes.",
    i: 4,
    p: 5,
    k: "t",
    src: ["mkt"],
    a: "Só enviar campanhas a quem deu consentimento no checkout.",
  },
];
export const DIMS = [
  "Político",
  "Económico",
  "Social",
  "Tecnológico",
  "Ambiental",
  "Legal",
] as const;

/* ---------------- SWOT e TOWS ---------------- */
export type SwotItem = { id: string; t: string; w: number; hyp?: boolean };
export const SWOT: Record<"S" | "W" | "O" | "T", SwotItem[]> = {
  S: [
    { id: "S1", t: "Curadoria de estilo clássico com conjuntos completos e Shop the look", w: 4 },
    { id: "S2", t: "Sem stock próprio: catálogo largo com pouco capital", w: 4 },
    { id: "S3", t: "Fotografia uniforme sem fundo, aprovada à mão", w: 3 },
    { id: "S4", t: "Painel próprio com dados de tráfego, agentes e rotinas", w: 3 },
  ],
  W: [
    { id: "W1", t: "Marca nova, sem avaliações nem notoriedade", w: 5 },
    { id: "W2", t: "Prazos e qualidade dependem de fornecedores fora da UE", w: 4 },
    { id: "W3", t: "Fotografias de fornecedor de lado ou em cabide", w: 3 },
    { id: "W4", t: "Pouco histórico de vendas para decidir com dados", w: 4 },
  ],
  O: [
    { id: "O1", t: "Moda online a crescer 5 a 10% por ano", w: 4 },
    { id: "O2", t: "Taxa de 3 € encarece a Shein e a Temu", w: 3 },
    { id: "O3", t: "Clientes de 25 a 44 anos com procura de estilo clássico", w: 4 },
    { id: "O4", t: "Compradores mais velhos a entrar no online", w: 2 },
  ],
  T: [
    { id: "T1", t: "Taxa de 3 € também sobre as encomendas da loja vindas da China", w: 5 },
    { id: "T2", t: "Plataformas grandes com preço muito baixo", w: 4 },
    { id: "T3", t: "Produtos retirados pelos fornecedores sem aviso", w: 3 },
    { id: "T4", t: "Regras de consentimento e acessibilidade", w: 3 },
  ],
};
export type Tows = { id: string; q: "SO" | "WO" | "ST" | "WT"; t: string; d: string; l: string[] };
export const TOWS: Tows[] = [
  {
    id: "SO1",
    q: "SO",
    t: "Vender conjuntos, não peças soltas",
    d: "Usar os conjuntos e o Shop the look para subir o valor médio da encomenda junto de quem tem 25 a 44 anos.",
    l: ["S1", "O3", "O1"],
  },
  {
    id: "SO2",
    q: "SO",
    t: "Posicionar como alternativa europeia às plataformas",
    d: "Entrega da Europa, preço final sem surpresas, curadoria.",
    l: ["S2", "S3", "O2"],
  },
  {
    id: "WO1",
    q: "WO",
    t: "Criar prova social",
    d: "Pedir avaliação após cada entrega e mostrar fotos de clientes com autorização.",
    l: ["W1", "O1"],
  },
  {
    id: "WO2",
    q: "WO",
    t: "Medir antes de investir",
    d: "Campanhas pequenas por canal com orçamento fixo até haver 3 meses de dados.",
    l: ["W4", "O1"],
  },
  {
    id: "ST1",
    q: "ST",
    t: "Trocar fornecedores fora da UE por armazéns europeus",
    d: "Prioridade a BigBuy, Printful UE e CJ com armazém europeu nos produtos mais vendidos.",
    l: ["S2", "T1", "T3"],
  },
  {
    id: "ST2",
    q: "ST",
    t: "Competir em estilo, não em preço",
    d: "Fotografia uniforme e conjuntos prontos onde as plataformas vendem peças soltas baratas.",
    l: ["S1", "S3", "T2"],
  },
  {
    id: "WT1",
    q: "WT",
    t: "Proteger a margem da taxa de 3 €",
    d: "Somar a taxa ao custo, juntar artigos da mesma categoria e rever preços abaixo de 30 €.",
    l: ["W2", "T1"],
  },
  {
    id: "WT2",
    q: "WT",
    t: "Cumprir antes de crescer",
    d: "Consentimento no checkout, centro de preferências e teste de acessibilidade.",
    l: ["W1", "T4"],
  },
];

/* ---------------- Tendências ---------------- */
export type Trend = {
  t: string;
  h: 0 | 1 | 2;
  f: number;
  up: boolean;
  fact: string;
  src: SourceKey[];
  a: string;
};
export const TRENDS: Trend[] = [
  {
    t: "Plataformas chinesas dominam a moda online",
    h: 0,
    f: 5,
    up: true,
    fact: "Shein lidera com 518 M USD em Portugal em 2025.",
    src: ["ecdb"],
    a: "Diferenciar por curadoria, conjuntos e confiança.",
  },
  {
    t: "Custos alfandegários em encomendas pequenas",
    h: 0,
    f: 5,
    up: true,
    fact: "3 € por categoria desde julho de 2026, até 2028.",
    src: ["taxa3"],
    a: "Recalcular margens e preferir armazéns na UE.",
  },
  {
    t: "Mais pessoas acima de 64 anos a comprar online",
    h: 1,
    f: 3,
    up: true,
    fact: "De 13,4% em 2022 para 24,4% em 2025.",
    src: ["marktest"],
    a: "Letra legível, contraste e checkout curto.",
  },
  {
    t: "Recolha em ponto de entrega",
    h: 1,
    f: 3,
    up: true,
    fact: "A preferência por levantar a encomenda subiu 35,7% num ano.",
    src: ["marktest"],
    a: "Oferecer entrega em ponto de recolha.",
  },
  {
    t: "Imagens e provadores com IA",
    h: 1,
    f: 3,
    up: true,
    fact: "Ferramentas de recorte e geração de imagem ficaram baratas.",
    src: [],
    a: "Usar IA só para cenário, nunca para alterar a peça.",
  },
  {
    t: "Moda circular e menos desperdício",
    h: 2,
    f: 2,
    up: true,
    fact: "UE proíbe destruir roupa não vendida, por fases até 2030.",
    src: ["espr"],
    a: "Comunicar o modelo sem stock parado.",
  },
];
export const HORIZONS = ["Agora", "Próximos 12 meses", "2 anos ou mais"] as const;
export const rankTrends = () => [...TRENDS].sort((a, b) => b.f * (3 - b.h) - a.f * (3 - a.h));

/* ---------------- Concorrência ---------------- */
export const COMPETITORS: { n: string; p: string; f: string; g: string }[] = [
  {
    n: "Shein, Temu e AliExpress",
    p: "Plataformas com milhares de novidades por dia e preço muito baixo.",
    f: "Preço, variedade, aplicação.",
    g: "Qualidade irregular, prazos longos e agora a taxa de 3 €.",
  },
  {
    n: "Zara e Massimo Dutti",
    p: "Cadeias espanholas com loja física e online em Portugal.",
    f: "Marca, lojas, trocas fáceis.",
    g: "Menos conjuntos prontos para um estilo clássico de preço médio.",
  },
  {
    n: "Zalando",
    p: "Marketplace europeu de marcas.",
    f: "Sortido, devoluções grátis.",
    g: "Sem curadoria de estilo própria.",
  },
  {
    n: "Lojas portuguesas de nicho no Instagram",
    p: "Marcas pequenas com venda por mensagem e site simples.",
    f: "Proximidade, comunidade.",
    g: "Catálogo curto e fotografia irregular.",
  },
];

/* ---------------- Cálculos sobre os dados ---------------- */
export type BiProduct = {
  id: string;
  title: string;
  category: string | null;
  gender: string | null;
  price: number | string;
  cost: number | string | null;
  stock_status: string | null;
  published: boolean | null;
  is_demo: boolean | null;
};
export type BiItem = {
  product_id: string | null;
  quantity: number;
  unit_price: number | string;
  created_at: string;
  status: string | null;
};
export type BiView = {
  product_id: string | null;
  created_at: string;
  event: string | null;
  channel: string | null;
  device: string | null;
  session_id: string | null;
};
export type BiCustomer = {
  segment: string | null;
  country: string | null;
  lifetime_value: number | string | null;
  marketing_consent: boolean | null;
  is_demo: boolean | null;
};
export type BiChannel = {
  name: string;
  platform: string | null;
  spend: number | string | null;
  clicks: number | null;
  conversions: number | null;
  revenue: number | string | null;
  last_sync_status: string | null;
  is_demo: boolean | null;
};

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Estados de encomenda que contam como venda (pendentes e canceladas ficam de fora). */
const SOLD = new Set(["confirmed", "shipped", "delivered"]);

export type Quadrant = "star" | "q" | "cow" | "dog";
export const QUAD: Record<Quadrant, { label: string; tone: Tone; action: string }> = {
  star: {
    label: "Estrela",
    tone: "pass",
    action: "Investir em anúncios e novidades para manter a liderança.",
  },
  q: {
    label: "Interrogação",
    tone: "warn",
    action: "Testar com orçamento curto: investir se converter, sair se não.",
  },
  cow: {
    label: "Vaca leiteira",
    tone: "info",
    action: "Manter sem grande investimento e usar a margem para crescer.",
  },
  dog: {
    label: "Cão",
    tone: "fail",
    action: "Reduzir, juntar a conjuntos ou retirar do catálogo.",
  },
};
export type CategoryRow = {
  category: string;
  products: number;
  views: number;
  viewsPrev: number;
  growth: number | null;
  revenue: number;
  share: number;
  relShare: number;
  margin: number | null;
  q: Quadrant;
  enough: boolean;
};

/**
 * Matriz BCG interna por categoria: crescimento = variação das visitas nos últimos 30 dias face aos 30 anteriores;
 * quota relativa = receita da categoria a dividir pela da maior (ou visitas, sem vendas).
 */
export function categoryPortfolio(
  products: BiProduct[],
  items: BiItem[],
  views: BiView[],
  now = Date.now(),
  growthCut = 0.1,
): CategoryRow[] {
  const live = products.filter((p) => p.published && !p.is_demo);
  const cat = new Map(live.map((p) => [p.id, p.category || "Sem categoria"]));
  const d30 = now - 30 * 864e5;
  const d60 = now - 60 * 864e5;
  const rows = new Map<string, CategoryRow & { m: number[] }>();
  const row = (c: string) => {
    let r = rows.get(c);
    if (!r)
      rows.set(
        c,
        (r = {
          category: c,
          products: 0,
          views: 0,
          viewsPrev: 0,
          growth: null,
          revenue: 0,
          share: 0,
          relShare: 0,
          margin: null,
          q: "dog",
          enough: false,
          m: [],
        }),
      );
    return r;
  };
  for (const p of live) {
    const r = row(cat.get(p.id)!);
    r.products++;
    if (n(p.cost) > 0 && n(p.price) > 0) r.m.push((n(p.price) - n(p.cost)) / n(p.price));
  }
  for (const v of views) {
    const c = v.product_id && cat.get(v.product_id);
    if (!c || (v.event ?? "view") !== "view") continue;
    const t = Date.parse(v.created_at);
    if (t >= d30) row(c).views++;
    else if (t >= d60) row(c).viewsPrev++;
  }
  for (const it of items) {
    const c = it.product_id && cat.get(it.product_id);
    if (!c || !SOLD.has(it.status ?? "") || Date.parse(it.created_at) < d60) continue;
    row(c).revenue += n(it.unit_price) * n(it.quantity);
  }
  const list = [...rows.values()];
  const totRev = list.reduce((t, r) => t + r.revenue, 0);
  const totViews = list.reduce((t, r) => t + r.views, 0);
  const basis = totRev > 0 ? "revenue" : "views";
  const max = Math.max(...list.map((r) => (basis === "revenue" ? r.revenue : r.views)), 0);
  return list
    .map(({ m, ...r }) => {
      const val = basis === "revenue" ? r.revenue : r.views;
      // Sem visitas no período anterior não há base para medir crescimento.
      const growth = r.viewsPrev > 0 ? (r.views - r.viewsPrev) / r.viewsPrev : null;
      const relShare = max > 0 ? val / max : 0;
      const share =
        basis === "revenue" ? (totRev ? r.revenue / totRev : 0) : totViews ? r.views / totViews : 0;
      const high = (growth ?? 0) >= growthCut;
      const lead = relShare >= 0.5;
      const q: Quadrant = high ? (lead ? "star" : "q") : lead ? "cow" : "dog";
      return {
        ...r,
        growth,
        relShare,
        share,
        margin: m.length ? m.reduce((a, b) => a + b, 0) / m.length : null,
        q,
        enough: growth != null && (r.views + r.viewsPrev >= 20 || r.revenue > 0),
      };
    })
    .sort((a, b) => b.share - a.share || b.products - a.products);
}

export function behaviour(views: BiView[]) {
  const sessions = new Map<
    string,
    {
      cart: boolean;
      checkout: boolean;
      order: boolean;
      product: boolean;
      device: string;
      channel: string;
    }
  >();
  // Registos antigos sem sessão ficam fora do funil para não contarem como sessões soltas.
  views.forEach((v) => {
    const k = v.session_id;
    if (!k) return;
    const s = sessions.get(k) ?? {
      cart: false,
      checkout: false,
      order: false,
      product: false,
      device: v.device ?? "desconhecido",
      channel: v.channel ?? "direto",
    };
    if (v.event === "cart") s.cart = true;
    if (v.event === "checkout") s.checkout = true;
    if (v.event === "order") s.order = true;
    if ((v.event ?? "view") === "view" && v.product_id) s.product = true;
    sessions.set(k, s);
  });
  const all = [...sessions.values()];
  const count = (f: (s: (typeof all)[number]) => boolean) => all.filter(f).length;
  const by = (key: "device" | "channel") => {
    const m = new Map<string, { n: number; orders: number }>();
    for (const s of all) {
      const o = m.get(s[key]) ?? { n: 0, orders: 0 };
      o.n++;
      if (s.order) o.orders++;
      m.set(s[key], o);
    }
    return [...m.entries()]
      .map(([k, v]) => ({ k, ...v, rate: v.n ? v.orders / v.n : 0 }))
      .sort((a, b) => b.n - a.n);
  };
  return {
    sessions: all.length,
    funnel: [
      { label: "Sessões", v: all.length },
      { label: "Viram um produto", v: count((s) => s.product) },
      { label: "Adicionaram ao carrinho", v: count((s) => s.cart) },
      { label: "Iniciaram checkout", v: count((s) => s.checkout) },
      { label: "Compraram", v: count((s) => s.order) },
    ],
    devices: by("device"),
    channels: by("channel"),
  };
}

export function segments(products: BiProduct[], customers: BiCustomer[]) {
  const live = products.filter((p) => p.published && !p.is_demo);
  const gender = new Map<string, number>();
  for (const p of live)
    gender.set(p.gender || "sem género", (gender.get(p.gender || "sem género") ?? 0) + 1);
  const bands = [
    { label: "Menos de 30 €", min: 0, max: 30 },
    { label: "30 a 59,99 €", min: 30, max: 60 },
    { label: "60 a 89,99 €", min: 60, max: 90 },
    { label: "90 € ou mais", min: 90, max: Infinity },
  ].map((b) => ({
    label: b.label,
    v: live.filter((p) => n(p.price) >= b.min && n(p.price) < b.max).length,
  }));
  const real = customers.filter((c) => !c.is_demo);
  const seg = new Map<string, { n: number; ltv: number }>();
  for (const c of real) {
    const k = c.segment || "Sem segmento";
    const o = seg.get(k) ?? { n: 0, ltv: 0 };
    o.n++;
    o.ltv += n(c.lifetime_value);
    seg.set(k, o);
  }
  return {
    gender: [...gender.entries()].map(([label, v]) => ({ label, v })).sort((a, b) => b.v - a.v),
    bands,
    customers: real.length,
    consent: real.filter((c) => c.marketing_consent).length,
    segments: [...seg.entries()].map(([label, o]) => ({ label, ...o })).sort((a, b) => b.n - a.n),
  };
}

export function campaignStats(channels: BiChannel[]) {
  const real = channels.filter((c) => !c.is_demo);
  const rows = real.map((c) => {
    const spend = n(c.spend);
    const rev = n(c.revenue);
    return {
      name: c.name,
      platform: c.platform ?? "",
      linked: c.last_sync_status === "connected",
      spend,
      clicks: n(c.clicks),
      conv: n(c.conversions),
      rev,
      roas: spend > 0 ? rev / spend : null,
      cpa: n(c.conversions) > 0 ? spend / n(c.conversions) : null,
    };
  });
  // Só contas ligadas entram nos totais: valores de contas desligadas podem estar desatualizados.
  const live = rows.filter((r) => r.linked);
  const spend = live.reduce((t, r) => t + r.spend, 0);
  const rev = live.reduce((t, r) => t + r.rev, 0);
  return {
    rows,
    spend,
    rev,
    roas: spend > 0 ? rev / spend : null,
    linked: live.length,
  };
}

export function ageRank(over: Record<string, number> = {}) {
  return AGE_BANDS.map((b) => ({ ...b, w: over[b.id] ?? b.w })).sort((a, b) => b.w - a.w);
}

/** Prioridade TOWS: média dos pesos SWOT ligados e ativos (0 a 100); suspensa sem um lado interno e outro externo. */
export function rankTows(weights: Record<string, number> = {}, off: Record<string, boolean> = {}) {
  const all = new Map(
    Object.values(SWOT)
      .flat()
      .map((i) => [i.id, i]),
  );
  return TOWS.map((s) => {
    const act = s.l.filter((id) => all.has(id) && !off[id]);
    const susp = !act.some((id) => /^[SW]/.test(id)) || !act.some((id) => /^[OT]/.test(id));
    const avg = act.length
      ? act.reduce((t, id) => t + (weights[id] ?? all.get(id)!.w), 0) / act.length
      : 0;
    return { ...s, score: susp ? 0 : Math.round((avg / 5) * 100), susp };
  }).sort((a, b) => b.score - a.score);
}
