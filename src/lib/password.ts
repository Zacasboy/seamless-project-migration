// As mesmas regras do Supabase Auth (Authentication → Email): é ele que as impõe, aqui só se explicam.
export const PASSWORD_MIN = 10;

/** Símbolos que o Supabase conta como símbolo. */
const SYMBOLS = /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/;

export const PASSWORD_HINT =
  "Pelo menos 10 caracteres, com maiúsculas, minúsculas, números e símbolos (por exemplo ! ou ?).";

/** Mensagem com o que falta à palavra-passe, ou null se cumpre as regras. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return `Use pelo menos ${PASSWORD_MIN} caracteres.`;
  const missing = [
    !/[a-z]/.test(pw) && "uma letra minúscula",
    !/[A-Z]/.test(pw) && "uma letra maiúscula",
    !/[0-9]/.test(pw) && "um número",
    !SYMBOLS.test(pw) && "um símbolo (por exemplo ! ou ?)",
  ].filter((m): m is string => !!m);
  if (!missing.length) return null;
  const last = missing.pop()!;
  return `Falta ${missing.length ? `${missing.join(", ")} e ${last}` : last}.`;
}
