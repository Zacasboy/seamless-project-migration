-- Verificação de permissões da base de dados. Só lê o catálogo: não altera nada nem lê dados de clientes.
-- Cada linha devolvida é um problema; sem linhas está tudo bem. Corre todos os dias em
-- .github/workflows/security-watch.yml e pode ser colada no SQL Editor do Supabase para ver o detalhe.
-- Uma exceção nova (função pública, tabela de leitura pública…) acrescenta-se aqui, na mesma alteração.
with
cmds(cmd) as (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')),
policies as (
  select tablename, policyname, permissive, cmd, roles,
         coalesce(qual, '') || ' ' || coalesce(with_check, '') as expr,
         roles && array['authenticated', 'public']::name[] as for_customers
  from pg_policies where schemaname = 'public'
),
tables as (
  select oid, relname, relrowsecurity from pg_class
  where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')
),
problems(rule, detail) as (
  select 'R1 tabela sem RLS', relname::text from tables where not relrowsecurity

  union all
  -- Os conteúdos destas tabelas são públicos; nas restantes, até a leitura de administrador pede dois passos.
  select 'R2 acesso de administrador sem dois passos', format('%s: %s (%s)', p.tablename, p.policyname, c.cmd)
  from policies p join cmds c on p.cmd in ('ALL', c.cmd)
  where p.permissive = 'PERMISSIVE' and p.for_customers and p.expr like '%has_role(%'
    and not (c.cmd = 'SELECT' and p.tablename in
      ('collections', 'collection_items', 'editorial_outfits', 'editorial_outfit_items',
       'store_settings', 'shipping_countries'))
    and not exists (
      select 1 from policies m
      where m.tablename = p.tablename and m.permissive = 'RESTRICTIVE' and m.for_customers
        and m.cmd in ('ALL', c.cmd) and m.expr like '%admin_mfa_ok()%')

  union all
  select 'R3 função com privilégios elevados aberta a clientes', p.oid::regprocedure::text
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype
    and (has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('authenticated', p.oid, 'execute'))
    and p.proname not in ('has_role', 'owner_exists', 'cancel_my_email_change_request')

  union all
  select 'R4 custo ou fornecedor visível a visitantes', a.attname::text
  from pg_attribute a
  where a.attrelid = to_regclass('public.products') and a.attname in ('cost', 'supplier')
    and has_column_privilege('anon', a.attrelid, a.attnum, 'select')

  union all
  select 'R5 produtos com custo legíveis por clientes', policyname::text
  from policies
  where tablename = 'products' and permissive = 'PERMISSIVE' and for_customers and cmd in ('ALL', 'SELECT')
    and policyname <> 'admin write'

  union all
  select 'R6 perfil: cliente pode editar mais do que o telefone', a.attname::text
  from pg_attribute a
  where a.attrelid = to_regclass('public.profiles') and a.attnum > 0 and not a.attisdropped
    and a.attname <> 'phone' and has_column_privilege('authenticated', a.attrelid, a.attnum, 'update')

  union all
  select 'R7 cliente pode alterar funções de utilizador', policyname::text
  from policies
  where tablename = 'user_roles' and permissive = 'PERMISSIVE' and cmd <> 'SELECT'
    and expr not like '%has_role(%'

  union all
  select 'R8 visitante pode escrever', format('%s (%s)', t.relname, c.cmd)
  from tables t cross join cmds c
  where c.cmd <> 'SELECT' and has_table_privilege('anon', t.oid, c.cmd)
    and not (t.relname = 'page_views' and c.cmd = 'INSERT')

  union all
  -- Sem security_invoker, uma vista ignora as regras RLS das tabelas.
  select 'R9 vista que ignora RLS', v.relname::text
  from pg_class v
  where v.relnamespace = 'public'::regnamespace and v.relkind in ('v', 'm')
    and (has_table_privilege('anon', v.oid, 'select') or has_table_privilege('authenticated', v.oid, 'select'))
    and not coalesce(v.reloptions && array['security_invoker=true', 'security_invoker=on'], false)
)
select rule, detail from problems order by rule, detail;
