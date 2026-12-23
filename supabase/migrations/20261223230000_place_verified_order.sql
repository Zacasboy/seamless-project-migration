-- Uma encomenda só pode ser criada pelo servidor da loja, que confirma primeiro o stock no fornecedor.
-- Antes, qualquer cliente com sessão podia chamar place_order diretamente e saltar essa verificação.
-- Aplicar DEPOIS de publicar o código que usa place_verified_order: o código anterior precisa da
-- permissão que aqui se retira. Não altera nem apaga dados.

create or replace function public.place_verified_order(
  _user_id uuid, _items jsonb, _shipping jsonb, _notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if _user_id is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  -- place_order lê o cliente de auth.uid(): vale só para esta transação.
  perform set_config('request.jwt.claim.sub', _user_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', _user_id, 'role', 'authenticated')::text, true);
  return public.place_order(_items, _shipping, _notes);
end $$;

revoke all on function public.place_verified_order(uuid, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.place_verified_order(uuid, jsonb, jsonb, text) to service_role;

revoke execute on function public.place_order(jsonb, jsonb, text) from authenticated;
