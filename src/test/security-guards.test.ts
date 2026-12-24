import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stripHtml } from "@/lib/import-products";

// Impede que voltem erros de segurança já corrigidos.

const read = (path: string) => readFileSync(path, "utf8");
const sources = readdirSync("src", { recursive: true, encoding: "utf8" })
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => join("src", f));
const filesWith = (pattern: RegExp) => sources.filter((f) => pattern.test(read(f)));

describe("código", () => {
  it("identificadores nunca usam Math.random (usar randomId)", () => {
    expect(filesWith(/Math\.random\(\)\s*\.toString/)).toEqual([]);
  });

  it("o HTML só é limpo em stripHtml", () => {
    expect(filesWith(/replace(All)?\(\s*\/<\[\^>\]/)).toEqual([
      join("src", "lib", "import-products.ts"),
    ]);
  });

  it("stripHtml com espaço não junta células nem deixa etiquetas", () => {
    expect(stripHtml("<td>Algodão</td><td>Azul</td>", " ")).toBe("Algodão Azul");
    expect(stripHtml("<scr<b>ipt>alert(1)</script>", " ")).not.toMatch(/<[^>]+>/);
  });
});

/** Problemas de uma migration. As anteriores a esta regra foram revistas e corrigidas à parte. */
function migrationProblems(raw: string): string[] {
  const sql = raw.replace(/--.*$/gm, "").toLowerCase();
  const problems: string[] = [];
  const has = (pattern: string) => new RegExp(pattern).test(sql);
  const name = (s: string) => s.replace(/^public\./, "").replace(/"/g, "");

  for (const [, table] of sql.matchAll(/create table (?:if not exists )?([\w."]+)/g))
    if (
      !has(
        `alter table (?:if exists )?(?:only )?(?:public\\.)?"?${name(table!)}"? enable row level security`,
      )
    )
      problems.push(`${name(table!)}: tabela sem RLS`);

  for (const [policy, table] of sql.matchAll(/create policy (?:"[^"]+"|\w+)\s+on ([\w."]+)[^;]*;/g))
    if (
      policy.includes("has_role(") &&
      !has(
        `create policy (?:"[^"]+"|\\w+)\\s+on (?:public\\.)?"?${name(table!)}"?\\s+as restrictive[^;]*admin_mfa_ok\\(`,
      )
    )
      problems.push(`${name(table!)}: acesso de administrador sem dois passos`);

  // Uma função nova pode ser chamada por qualquer pessoa enquanto não se retirar esse acesso.
  for (const [, fn] of sql.matchAll(
    /create (?:or replace )?function ([\w."]+)(?:(?!create (?:or replace )?function)[\s\S])*?security definer/g,
  ))
    if (
      !has(
        `revoke (?:all|execute)[^;]* on function (?:public\\.)?"?${name(fn!)}"?[^;]* from [^;]*public`,
      )
    )
      problems.push(`${name(fn!)}: função com privilégios elevados aberta a todos`);

  return problems;
}

describe("migrations", () => {
  const REVIEWED_UNTIL = "20261224120000";

  it("as novas exigem RLS, dois passos e funções fechadas", () => {
    const found = readdirSync("supabase/migrations")
      .filter((f) => f.endsWith(".sql") && f.slice(0, 14) > REVIEWED_UNTIL)
      .flatMap((f) =>
        migrationProblems(read(join("supabase/migrations", f))).map((p) => `${f}: ${p}`),
      );
    expect(found).toEqual([]);
  });

  it("a verificação apanha os erros que já aconteceram", () => {
    expect(
      migrationProblems(`
        create table public.portes (id int);
        create policy "admin update" on public.portes for update to authenticated
          using (public.has_role(auth.uid(), 'admin'));
        create function public.refs(ids uuid[]) returns text language sql security definer as $$ select '' $$;
      `),
    ).toEqual([
      "portes: tabela sem RLS",
      "portes: acesso de administrador sem dois passos",
      "refs: função com privilégios elevados aberta a todos",
    ]);
  });

  it("a verificação aceita uma migration bem feita", () => {
    expect(
      migrationProblems(`
        create table if not exists public.portes (id int);
        alter table public.portes enable row level security;
        create policy "admin update" on public.portes for update to authenticated
          using (public.has_role(auth.uid(), 'admin'));
        create policy "mfa: admin update" on public.portes as restrictive for update to authenticated
          using ((select public.admin_mfa_ok()));
        create function public.refs(ids uuid[]) returns text language sql security definer as $$ select '' $$;
        revoke execute on function public.refs(uuid[]) from public, anon, authenticated;
      `),
    ).toEqual([]);
  });
});
