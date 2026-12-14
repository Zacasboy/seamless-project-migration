// Pedidos ao Nano Banana (google/nano-banana) para as fotografias dos conjuntos.
// Baseados no "Master Prompt" definido pela Pallessiani (flat lay Old Money / Quiet Luxury e editorial com modelo).

const FIDELITY =
  "GARMENT FIDELITY. The supplied images are product photos of ONE outfit; each image shows one product. Reproduce every product " +
  "exactly once, faithfully: original colours, silhouette, proportions, fabric appearance, patterns, textures, collars, buttons, cuffs, " +
  "stitching, logos and footwear shape. Do not redesign, replace, recolour or invent products. If a product photo shows it worn by a person, " +
  "on a hanger or on a mannequin, use only the garment itself. The original garment colours always take priority over any palette.";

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
  "ONLY THE SUPPLIED PRODUCTS. The model wears and carries only the supplied products plus plain, unobtrusive basics needed to " +
    "complete the look (e.g. a plain undershirt or plain socks); no sunglasses, watches, jewellery, bags or other added accessories.",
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

/** Pedido final: o modo escolhido mais a paleta do conjunto, se houver. */
export function outfitPrompt(mode: OutfitShot, palette?: string) {
  const base = mode === "modelo" ? MODEL_PROMPT : FLATLAY_PROMPT;
  const p = palette?.trim().slice(0, 120);
  return p ? `${base}\n\nTHIS OUTFIT'S COLOUR DIRECTION: ${p}. Still never recolour a product.` : base;
}
