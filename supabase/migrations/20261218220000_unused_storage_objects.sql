-- Imagens sem uso no Storage: ficheiros de um bucket cujo nome não aparece em nenhuma linha
-- de nenhuma tabela do esquema public. Só leitura; quem apaga é o servidor do painel, pela
-- API do Storage, depois de confirmar que o utilizador é administrador com dois passos.
-- Procura em todas as tabelas (e não numa lista fixa) para que uma tabela nova que guarde
-- endereços de imagens nunca leve a apagar ficheiros em uso.
create or replace function public.unused_storage_objects(
  p_bucket text,
  p_min_age interval default interval '24 hours'
)
returns table (name text, size bigint, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
  part text;
  refs text := '';
begin
  for t in
    select c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format(
      'select coalesce(string_agg(r::text, %L), %L) from public.%I r where strpos(r::text, %L) > 0',
      ' ', '', t.relname, p_bucket
    ) into part;
    refs := refs || ' ' || part;
  end loop;

  return query
    select o.name, coalesce((o.metadata ->> 'size')::bigint, 0), o.created_at
    from storage.objects o
    where o.bucket_id = p_bucket
      and o.created_at < now() - p_min_age
      and strpos(refs, o.name) = 0
    order by o.created_at;
end;
$$;

revoke all on function public.unused_storage_objects(text, interval) from public, anon, authenticated;
grant execute on function public.unused_storage_objects(text, interval) to service_role;
