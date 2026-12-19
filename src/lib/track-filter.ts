// Visitas que não contam no Tráfego: a equipa da loja e os navegadores automáticos (robôs,
// verificações de servidores, pré-visualizações). Assim os números do painel são só de clientes.

/** Marca guardada no navegador de quem entra no painel como administrador. */
export const NO_TRACK_KEY = "pallessiani:nao-contar";

// Robôs de pesquisa e de redes sociais, ferramentas de teste e navegadores sem janela.
const BOT_UA =
  /bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|preview|vercel|facebookexternalhit|embedly|whatsapp|telegram|discord|slack|skype|playwright|puppeteer|selenium|phantom|python|curl|wget|httpclient|okhttp|axios|node-fetch|go-http|java\//i;

export function isAutomated(nav: { userAgent?: string; webdriver?: boolean } | undefined): boolean {
  if (!nav) return true;
  if (nav.webdriver) return true;
  const ua = nav.userAgent ?? "";
  return ua.trim() === "" || BOT_UA.test(ua);
}

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Este navegador pertence à equipa (já entrou no painel como administrador). */
export function isTeamBrowser(): boolean {
  return storage()?.getItem(NO_TRACK_KEY) === "1";
}

/** Chamado pelo painel quando confirma que o utilizador é administrador. */
export function markTeamBrowser() {
  try {
    storage()?.setItem(NO_TRACK_KEY, "1");
  } catch {
    /* sem armazenamento: as visitas desta pessoa continuam a contar */
  }
}

export function shouldSkipTracking(): boolean {
  if (typeof window === "undefined") return true;
  return isTeamBrowser() || isAutomated(typeof navigator === "undefined" ? undefined : navigator);
}
