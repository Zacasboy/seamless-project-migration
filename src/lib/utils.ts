import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Só deixa passar ligações http(s) e mailto/tel. Qualquer outro esquema (javascript:, data:, vbscript:)
 * vira "#", para que um endereço vindo de um fornecedor, da web ou de um agente nunca execute código.
 */
export function safeHref(raw: unknown): string {
  if (typeof raw !== "string") return "#";
  const v = raw.trim();
  if (/^(mailto|tel):/i.test(v)) return v;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "#";
  } catch {
    return "#";
  }
}
