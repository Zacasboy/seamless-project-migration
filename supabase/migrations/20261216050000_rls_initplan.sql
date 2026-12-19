-- Regras de acesso (RLS): auth.uid() passa a ser avaliado uma vez por consulta, não por linha
-- (aviso auth_rls_initplan do Supabase). Só muda o desempenho; quem pode ler/escrever fica igual.
-- ALTER POLICY mantém o nome, os papéis e o tipo (permissiva/restritiva) de cada regra.
do $$
declare
  p record;
  q text;
  c text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') ~ 'auth\.uid\(\)' or coalesce(with_check, '') ~ 'auth\.uid\(\)')
      and coalesce(qual, '') !~ 'SELECT auth\.uid\(\)'
      and coalesce(with_check, '') !~ 'SELECT auth\.uid\(\)'
  loop
    q := regexp_replace(p.qual, 'auth\.uid\(\)', '(select auth.uid())', 'g');
    c := regexp_replace(p.with_check, 'auth\.uid\(\)', '(select auth.uid())', 'g');
    execute format(
      'alter policy %I on %I.%I%s%s',
      p.policyname, p.schemaname, p.tablename,
      case when q is not null then format(' using (%s)', q) else '' end,
      case when c is not null then format(' with check (%s)', c) else '' end
    );
  end loop;
end $$;
