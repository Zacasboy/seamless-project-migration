// Imagens de produto.
// As imagens de exemplo do Lovable (/__l5e/assets-v1/...) não foram migradas.
// Só são usados URLs guardados em products.image_url; sem URL, o componente
// ProductImage mostra um fundo neutro com o nome do produto.

// --- Tamanhos ---------------------------------------------------------------------------------
// As fotografias originais chegam a ter 2 MB. A loja pede-as já reduzidas e em WebP:
// - AliExpress: o próprio servidor deles faz os tamanhos ("….jpg_480x480q75.jpg_.webp");
// - Supabase, CJ e Printful: otimizador de imagens da Vercel (só existe nas publicações da Vercel).
// Outros endereços ficam como estão. Se uma versão reduzida falhar, volta-se à original (ver Photo).

const ALIEXPRESS_WIDTHS = [220, 480, 640, 960] as const;
/** Larguras aceites pelo otimizador da Vercel (vite.config.ts lê esta lista). */
export const OPTIMIZED_WIDTHS = [320, 640, 1200] as const;
export const OPTIMIZED_QUALITY = 75;
/** Origens que o otimizador da Vercel pode ler (expressões regulares, no formato da Vercel). */
export const OPTIMIZED_SOURCES = [
  {
    hostname: "^fybrptjsdubegufwdsrk\\.supabase\\.co$",
    pathname: "^/storage/v1/object/public/.*$",
  },
  { hostname: "^(cf|oss-cf)\\.cjdropshipping\\.com$", pathname: "^/.*$" },
  { hostname: "^files\\.cdn\\.printful\\.com$", pathname: "^/files/.*$" },
];

const SOURCES = OPTIMIZED_SOURCES.map((s) => ({
  host: new RegExp(s.hostname),
  path: new RegExp(s.pathname),
}));
const ALIEXPRESS_PHOTO = /^https:\/\/ae\d+\.alicdn\.com\/kf\/[\w-]+\.(?:jpe?g|png|webp)$/i;

// Definido em vite.config.ts: true só nas compilações feitas na Vercel.
const onVercel = () => import.meta.env["VITE_IMAGE_OPTIMIZER"] === "vercel";

function sizer(src: string): { widths: readonly number[]; url: (w: number) => string } | null {
  if (ALIEXPRESS_PHOTO.test(src))
    return { widths: ALIEXPRESS_WIDTHS, url: (w) => `${src}_${w}x${w}q75.jpg_.webp` };
  if (!onVercel() || !src.startsWith("https://")) return null;
  let u: URL;
  try {
    u = new URL(src);
  } catch {
    return null;
  }
  if (!SOURCES.some((s) => s.host.test(u.hostname) && s.path.test(u.pathname))) return null;
  return {
    widths: OPTIMIZED_WIDTHS,
    url: (w) => `/_vercel/image?url=${encodeURIComponent(src)}&w=${w}&q=${OPTIMIZED_QUALITY}`,
  };
}

/** Endereço da fotografia com pelo menos esta largura (ou a maior que houver). */
export function photoUrl(src: string, width: number) {
  const s = sizer(src);
  return s ? s.url(s.widths.find((w) => w >= width) ?? s.widths.at(-1)!) : src;
}

/** Todos os tamanhos da fotografia, para o navegador escolher (atributo srcset). */
export function photoSet(src: string) {
  const s = sizer(src);
  return s?.widths.map((w) => `${s.url(w)} ${w}w`).join(", ");
}

/** Troca uma versão reduzida que falhou pela original. Devolve false se já era a original. */
export function showOriginal(img: HTMLImageElement, original: string) {
  if (!original || img.getAttribute("src") === original) return false;
  img.removeAttribute("srcset");
  img.removeAttribute("sizes");
  img.src = original;
  return true;
}

export function productImage(p: { image_key?: string | null; image_url?: string | null }) {
  const url = p.image_url?.trim();
  if (!url || url.startsWith("/__l5e/")) return "";
  return url;
}
