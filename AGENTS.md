# Pallessiani

App TanStack Start + Supabase (projeto `pallessiani`). Usar `bun`.

## Segurança

- `src/test/security-guards.test.ts` impede erros já corrigidos (identificadores com `Math.random`, limpeza de HTML
  à mão, migrations sem dois passos ou com funções abertas). Se falhar, corrigir o código, não o teste.
- `supabase/checks/permissions.sql` verifica as permissões reais de produção todos os dias. Correr depois de
  aplicar uma migration: tem de devolver zero linhas.
- Pacotes: `bun audit` tem de ficar limpo. A CI recusa vulnerabilidades altas; a vigilância diária avisa das moderadas.
