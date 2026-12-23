// Endereços antigos (em português) → endereços atuais (em inglês).
// Continuam em uso fora do código: emails enviados, regresso da Stripe, redes sociais, favoritos e Google.

const STORE: Record<string, string> = {
  home: "",
  loja: "shop",
  produto: "product",
  carrinho: "cart",
  encomendar: "checkout",
  obrigado: "order-confirmation",
  conta: "account",
  conjuntos: "outfits",
  contacto: "contact",
  termos: "terms-and-conditions",
  privacidade: "privacy-policy",
};

const ADMIN: Record<string, string> = {
  agentes: "agents",
  encomendas: "orders",
  produtos: "products",
  importar: "import",
  colecoes: "collections",
  conjuntos: "outfits",
  fotografias: "photos",
  clientes: "customers",
  canais: "channels",
  trafego: "traffic",
  fornecedores: "suppliers",
  utilizadores: "users",
  definicoes: "settings",
};

const lookup = (map: Record<string, string>, key: string | undefined) =>
  key !== undefined && Object.hasOwn(map, key) ? map[key] : undefined;

/** Caminho atual para um caminho antigo; os restantes ficam iguais. */
export function currentPath(path: string): string {
  const [, first, ...rest] = path.split("/");
  if (first === "admin") {
    const page = lookup(ADMIN, rest[0]);
    return page === undefined ? path : ["", "admin", page, ...rest.slice(1)].join("/");
  }
  const page = lookup(STORE, first);
  if (page === undefined) return path;
  // Só o produto tem endereços por baixo; sem isto, /home//site.com daria um caminho para outro site.
  if (first !== "produto") return rest.some(Boolean) ? path : `/${page}`;
  return ["", page, ...rest].join("/");
}

/** Redirecionamento permanente de um endereço antigo, com os parâmetros (UTM, encomenda, login) intactos. */
export function legacyRedirect(request: Request): Response | undefined {
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;
  const url = new URL(request.url);
  const path = currentPath(url.pathname);
  if (path === url.pathname) return undefined;
  return new Response(null, { status: 301, headers: { Location: path + url.search } });
}
