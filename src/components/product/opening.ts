// De onde a vista rápida se abre: a fotografia em que o cliente clicou cresce até ao palco.
type Opening = { rect: DOMRect; at: number };
let opening: Opening | null = null;
const FRESH_MS = 2500;

export function rememberOpening(el: HTMLElement) {
  const img = (el.querySelector("img") ?? el.closest("article,li")?.querySelector("img")) || null;
  const rect = img?.getBoundingClientRect();
  opening = rect && rect.width > 0 ? { rect, at: Date.now() } : null;
}

export function takeOpening() {
  const o = opening;
  opening = null;
  return o && Date.now() - o.at < FRESH_MS ? o.rect : null;
}
