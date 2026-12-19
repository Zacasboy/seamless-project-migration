// Pedidos ao Nano Banana (google/nano-banana) para as fotografias dos conjuntos.
// Baseados no "Master Prompt" definido pela Pallessiani (flat lay Old Money / Quiet Luxury e editorial com modelo).

const FIDELITY =
  "GARMENT FIDELITY. The supplied images are product photos of ONE outfit; each image shows one product. Reproduce every product " +
  "exactly once, faithfully: original colours, silhouette, proportions, fabric appearance, patterns, textures, collars, buttons, cuffs, " +
  "stitching, logos and footwear shape. Do not redesign, replace, recolour or invent products. If a product photo shows it worn by a person, " +
  "on a hanger or on a mannequin, use only the garment itself. The original garment colours always take priority over any palette. " +
  "CONSTRUCTION IS FIXED: keep each product's exact neckline and collar type, hood or no hood, sleeve length, closure (buttons, zip, " +
  "placket), pockets, knit or weave and fit. Never add a hood, zip, collar, pocket, drawstring, print or logo that the product does not " +
  "have, and never remove one it has. If the person in a reference photo wears other clothes, ignore them: only the named product counts.";

const PALETTE =
  "COLOUR HARMONY. Old Money / Quiet Luxury / contemporary European menswear. Use the palette only to choose accessories and background, " +
  "never to recolour products: Vanilla Silk #F3E7D5, Alpine Oat #D8C8B5, Warm Greige #A99A8D, cream, ivory, beige, camel, chocolate, espresso, " +
  "navy, charcoal, black, olive, forest green, burgundy, Cherry Velvet #5A1F25, Bordeaux Noir #32171B. Good pairings: navy + cream, beige + chocolate, " +
  "grey + white, chocolate + cream, black + grey, burgundy + beige, olive + cream, navy + camel. At most three dominant colour families.";

const AVOID =
  "AVOID: rigid grid or e-commerce product layout, collage or cut-out look, perfect symmetry, items all parallel, floating items, missing contact " +
  "shadows, impossible overlaps, deformed sleeves, collars, trousers or shoes, duplicated products, added accessories or items not supplied, wrong colours or proportions, cropped or partially " +
  "missing garments, hangers, mannequins, plastic or textureless fabric, excessive wrinkles, CGI, 3D render or illustration look, harsh flash, " +
  "oversaturation, invented brand logos, clutter, decorative props, text, labels or watermarks.";

export const FLATLAY_PROMPT = [
  "Act as a professional luxury menswear stylist, art director and commercial fashion photographer. Create ONE premium overhead flat lay " +
    "photograph (perfect 90-degree top-down view) of the outfit made from the supplied product images, as if a human stylist laid each item " +
    "on the surface by hand, adjusted the fabrics and composed the shot.",
  "COMPOSITION. Every garment complete, laid flat and fully inside the frame with a small margin. The main garment (top or jacket) is the focal " +
    "point, laid flat with sleeves naturally relaxed, folded or angled. Trousers laid lengthwise beside it and partly overlapping it, with a " +
    "realistic crease. Shoes as a matching pair, one slightly angled, below. Supplied accessories (if any) placed in the free space at slightly different angles. " +
    "Natural asymmetry and organic spacing; overlapping garments interact naturally.",
  "HUMAN STYLING IMPERFECTION RULE (critical). Keep the subtle, believable imperfections of a real stylist: slightly varied angles, relaxed folds, " +
    "natural fabric volume and thickness, realistic collar and cuff positioning, realistic overlaps. Avoid both random disorder and mathematically " +
    "perfect alignment: intentionally styled, adjusted by human hands, yet naturally imperfect. Do not overdo wrinkles.",
  FIDELITY,
  "ONLY THE SUPPLIED PRODUCTS. Show exactly the products in the supplied images and nothing else: do NOT add sunglasses, watches, " +
    "socks, wallets, jewellery, belts, shoes, bags or any other accessory or garment that is not in the supplied images.",
  PALETTE,
  "BACKGROUND AND LIGHT. A refined neutral surface (warm beige, soft taupe, light greige, warm grey or muted cream) with a subtle realistic texture. " +
    "Soft natural studio light, gentle directional shadows, realistic contact shadows under every item, balanced exposure, natural fabric highlights.",
  "OUTPUT. A real photograph by a professional fashion photographer for a luxury European menswear editorial: sophisticated, understated, " +
    "timeless, with realistic textile detail and photographic depth.",
  AVOID,
].join("\n\n");

export const MODEL_PROMPT = [
  "Act as a professional luxury fashion photographer and menswear creative director. Using the supplied product images as strict references, " +
    "create ONE photorealistic full-body editorial photograph of an adult male model wearing exactly this outfit.",
  FIDELITY,
  "ONLY THE SUPPLIED PRODUCTS (critical). The model wears and carries only the supplied products and nothing else: no extra shirt, " +
    "sweater, t-shirt or knitwear under a jacket, no belt, no extra shoes, no socks in a visible contrasting colour, no sunglasses, watches, " +
    "jewellery, scarves, hats, bags or any other garment or accessory that is not in the supplied images. If a jacket or coat is the only " +
    "upper-body product, the model wears it closed (zipped or buttoned) so that nothing is visible underneath.",
  "FIT. The model wears every product naturally: realistic fit, fabric tension, folds, drape and movement.",
  "MODEL AND POSE. Natural-looking, elegant, relaxed and confident: standing naturally, one hand casually in a pocket, relaxed shoulders, natural " +
    "weight distribution. No exaggerated poses, no mannequin look.",
  "ENVIRONMENT. A refined European setting that complements the clothes without becoming the subject: historic street, elegant stone architecture, " +
    "minimalist luxury interior or classic café.",
  PALETTE,
  "PHOTOGRAPHY. Full body in frame, natural daylight, realistic shadows, authentic skin texture, accurate body proportions, detailed fabric. " +
    "A real photograph from a premium European brand campaign, not CGI or an illustration. No text, watermarks or invented branding.",
].join("\n\n");

export type OutfitShot = "flatlay" | "modelo";
export type OutfitItem = { title: string; kind?: string | undefined };
export type OutfitGap = "cima" | "calcas" | "calcado";

// Os nomes dos produtos estão em português: traduz o tipo e os detalhes de construção que a IA tem de respeitar.
const HINTS: [RegExp, string][] = [
  // Alguns nomes antigos dizem «com capuz» por engano: o capuz segue sempre a fotografia do produto.
  [/com capuz|hoodie|capuz/i, "hood only if the reference photo shows one"],
  [/\bpolo\b/i, "polo shirt: soft polo collar and short button placket, NO hood"],
  [/camisa|shirt\b/i, "shirt: pointed shirt collar and full button front, NO hood"],
  [/t-?shirt|\btee\b/i, "t-shirt: crew neck, no collar, NO hood"],
  [/sweat(shirt)?\b/i, "sweatshirt"],
  [/camisola|sweater|pullover|su[eé]ter/i, "sweater"],
  [/cardigan|casaco de malha/i, "cardigan: open front with buttons"],
  [/blus[ãa]o|bomber|jaqueta/i, "jacket"],
  [/blazer/i, "blazer: lapels"],
  [/casaco|coat|sobretudo/i, "jacket or coat"],
  [/colete/i, "waistcoat"],
  [/\bmalha\b|knit/i, "knitted fabric"],
  [/ganga|denim|jeans/i, "denim"],
  [/\bpele\b|couro|leather/i, "leather look"],
  [/(^|\s)l[ãa](\s|$)|wool/i, "wool"],
  [/linho|linen/i, "linen"],
  [/perna larga|wide/i, "wide-leg"],
  [/cal[çc]as?|trousers|pants|chino/i, "trousers"],
  [/cal[çc][õo]es|shorts/i, "shorts"],
  [/sapatilhas?|t[ée]nis|sneakers?/i, "sneakers"],
  [/mocassins?|loafers?/i, "loafers"],
  [/botas?|boots?/i, "boots"],
  [/sapatos?|shoes?/i, "shoes"],
  [/meias?|socks?/i, "socks"],
  [/cinto|belt/i, "belt"],
  [/cachecol|scarf/i, "scarf"],
  [/gorro|beanie/i, "beanie"],
  [/bon[ée]|chap[ée]u|\bcap\b|\bhat\b/i, "hat or cap"],
];

/** Descrição em inglês do tipo e da construção de um produto, a partir do nome e da categoria. */
export function describeItem(it: OutfitItem) {
  const text = `${it.title} ${it.kind ?? ""}`;
  const hood = /capuz|hood/i.test(text);
  const hints = HINTS.filter(([re]) => re.test(text)).map(([, h]) => (hood ? h.replace(/, NO hood/, "") : h));
  // Sem capuz no nome: diz explicitamente que não tem (o erro mais comum é inventá-lo nas camisolas).
  if (!hood && /polo|camis|sweat|malha|knit|t-?shirt|blus|casaco|cardigan|jacket|coat/i.test(text) && !hints.some((h) => /NO hood/.test(h)))
    hints.push("NO hood");
  return [...new Set(hints)].join("; ");
}

/** Lista explícita das peças: a IA sabe quantas são e o que é cada imagem, e que não há mais nenhuma. */
function itemList(items: OutfitItem[]) {
  const lines = items.map((it, i) => {
    const d = describeItem(it);
    return `${i + 1}. Image ${i + 1}: ${clean(it.title)}${it.kind ? ` (${clean(it.kind)})` : ""}${d ? ` — ${d}` : ""}`;
  });
  return (
    `THE OUTFIT HAS EXACTLY ${items.length} PRODUCTS, one per supplied image, in this order:\n${lines.join("\n")}\n` +
    `Every one of these ${items.length} products must be visible, and no other garment, shoe or accessory may appear. ` +
    "If a name disagrees with its image, the image is right."
  );
}
const clean = (t: string) => t.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

// Partes do corpo sem produto: a IA não as inventa, o enquadramento esconde-as.
const GAP_RULE: Record<OutfitGap, string> = {
  calcado: "No footwear is supplied: frame the photograph from the head to mid-shin so that the feet are not visible. Do not invent shoes.",
  calcas: "No trousers are supplied: frame the photograph from the head to the waist. Do not invent trousers.",
  cima: "No upper-body garment is supplied: frame the photograph from the waist down. Do not invent a shirt, sweater or jacket.",
};

/** Pedido final: o modo escolhido, as peças do conjunto, o que falta (modelo vestido) e a paleta, se houver. */
export function outfitPrompt(mode: OutfitShot, palette?: string, items: OutfitItem[] = [], gaps: OutfitGap[] = []) {
  const parts = [mode === "modelo" ? MODEL_PROMPT : FLATLAY_PROMPT];
  if (items.length) parts.push(itemList(items));
  if (mode === "modelo" && gaps.length) parts.push(`FRAMING FOR MISSING PRODUCTS. ${gaps.map((g) => GAP_RULE[g]).join(" ")}`);
  const p = palette?.trim().slice(0, 120);
  if (p) parts.push(`THIS OUTFIT'S COLOUR DIRECTION: ${p}. Still never recolour a product.`);
  return parts.join("\n\n");
}

/**
 * Pedido ao Gemini para encontrar cada peça do conjunto na fotografia gerada (imagem 1) e apontar
 * o que lá aparece a mais. As imagens 2… são as fotografias originais das peças, pela ordem da lista.
 */
export function detectPrompt(items: OutfitItem[], catalog: OutfitItem[] = []) {
  const list = items
    .map((it, i) => {
      const d = describeItem(it);
      return `p${i + 1}: ${clean(it.title)}${it.kind ? ` (${clean(it.kind)})` : ""}${d ? ` [${d}]` : ""} — reference image ${i + 2}`;
    })
    .join("\n");
  const cands = catalog.map((it, i) => `c${i + 1}: ${clean(it.title)}${it.kind ? ` (${clean(it.kind)})` : ""}`).join("\n");
  return [
    "You are a precise fashion product detector. Image 1 is a photograph of an outfit (a flat lay or a person wearing it). " +
      "The other images are the original product photos of the outfit, in the order of this list:",
    list,
    "TASK 1. For every listed product, find where that exact product appears in image 1 and give a tight bounding box around the " +
      "visible part of the garment only (not the whole person). Use [ymin, xmin, ymax, xmax] normalised to 0-1000 relative to image 1. " +
      "Shoes and socks: one box around the pair. If a product is not visible, set found to false. " +
      "The reference image is the truth; product names can be wrong. " +
      "Then compare it with its reference image and set same to false if the construction differs (hood, collar, neckline, sleeve " +
      "length, closure, pockets, pattern, logo, colour or type of garment), with a short English description of the difference in diff.",
    "TASK 2. List every other garment, shoe or accessory visible in image 1 that is NOT one of the listed products (for example a " +
      "sweater under a jacket, a belt, a watch, sunglasses, socks in a visible colour, a bag). Ignore skin, hair, the background and props " +
      "that are not worn or carried. For each, give a short English label, its bounding box and, if it clearly matches one of these " +
      "shop products, its id; otherwise null:",
    cands || "(no shop products to match)",
    'Answer with JSON only, no prose: {"pieces":[{"id":"p1","found":true,"box":[ymin,xmin,ymax,xmax],"same":true,"diff":""}],' +
      '"extras":[{"label":"grey knit sweater","box":[ymin,xmin,ymax,xmax],"catalog":"c3"}]}',
  ].join("\n\n");
}
