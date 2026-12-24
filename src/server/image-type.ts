// Formato real de uma fotografia. Alguns fornecedores enviam "image/jpg" (nome que não existe) ou um
// tipo errado: os primeiros bytes do ficheiro dizem o que ele é.
const ALIAS: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/x-png": "image/png",
};
const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

/** Tipo da imagem pelos bytes; se não os reconhecer, o que o servidor indicou (com o nome correto). */
export function imageType(header: string | null, bytes: Uint8Array): string {
  if (starts(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (starts(bytes, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8))
    return "image/webp";
  // "ftypavif" / "ftypavis"
  if (starts(bytes, [0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69], 4)) return "image/avif";
  const type = (header ?? "").split(";")[0]!.trim().toLowerCase();
  return ALIAS[type] ?? type;
}

/** Formatos que os modelos de imagem sabem ler. */
export const isReadable = (type: string) => /^image\/(jpeg|png|webp|gif)$/.test(type);
