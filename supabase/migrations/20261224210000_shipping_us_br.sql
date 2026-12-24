-- Entregas para os Estados Unidos e o Brasil, preparadas mas fechadas: só Portugal continua ativo.
-- Fora da União não há IVA português (vat_rate 0) e o cliente paga os direitos de importação à
-- entrega. O limite de 150 € por encomenda passa a valer só onde há IVA do país (regime IOSS).
-- Nos EUA a morada leva o estado. Só acrescenta: não altera nem apaga encomendas.
alter table public.shipping_countries
  add column if not exists max_goods numeric(12,2) check (max_goods > 0);
update public.shipping_countries set max_goods = 150 where vat_rate > 0 and code <> 'PT';

insert into public.shipping_countries (code, cost, vat_rate, active) values
  ('US', null, 0, false),
  ('BR', null, 0, false)
on conflict (code) do nothing;

create or replace function public.place_order(_items jsonb, _shipping jsonb, _notes text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _uid uuid := auth.uid();
  _order uuid;
  _country text := coalesce(nullif(_shipping->>'country',''), 'PT');
  _state text := case when _country = 'US' then upper(coalesce(_shipping->>'state','')) else '' end;
  _shipping_cost numeric(12,2);
  _max_goods numeric(12,2);
  _total numeric(12,2) := 0;
  _line jsonb;
  _p record;
  _qty int;
begin
  if _uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) = 0 or jsonb_array_length(_items) > 20 then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  select cost, max_goods into _shipping_cost, _max_goods
    from public.shipping_countries where code = _country and active;
  if not found then raise exception 'country_unavailable' using errcode = '22023'; end if;
  if jsonb_typeof(_shipping) <> 'object'
     or length(coalesce(_shipping->>'name','')) not between 2 and 120
     or length(coalesce(_shipping->>'address','')) not between 5 and 200
     or coalesce(_shipping->>'postal_code','') !~
        (case when _country = 'PT' then '^\d{4}-\d{3}$' else '^[A-Za-z0-9][A-Za-z0-9 -]{2,11}$' end)
     or length(coalesce(_shipping->>'city','')) not between 2 and 80
     or coalesce(_shipping->>'phone','') !~ '^\+?[0-9 ]{9,16}$'
     or (_country = 'US' and _state !~ '^[A-Z]{2}$') then
    raise exception 'invalid_shipping' using errcode = '22023';
  end if;
  if _notes is not null and length(_notes) > 1000 then raise exception 'invalid_notes' using errcode = '22023'; end if;
  if (select count(*) from public.orders where user_id = _uid and status = 'pending'
        and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'rate_limited' using errcode = '53400';
  end if;

  insert into public.orders (user_id, status, total, shipping_cost, currency, shipping, notes)
  values (_uid, 'pending', _shipping_cost, _shipping_cost, 'EUR',
          jsonb_build_object(
            'name', left(_shipping->>'name',120), 'phone', left(_shipping->>'phone',17),
            'address', left(_shipping->>'address',200), 'postal_code', _shipping->>'postal_code',
            'city', left(_shipping->>'city',80), 'country', _country,
            'nif', left(coalesce(_shipping->>'nif',''),9))
          || case when _state <> '' then jsonb_build_object('state', _state) else '{}'::jsonb end,
          nullif(trim(_notes),''))
  returning id into _order;

  for _line in select * from jsonb_array_elements(_items) loop
    _qty := (_line->>'quantity')::int;
    if _qty is null or _qty < 1 or _qty > 10 then raise exception 'invalid_quantity' using errcode = '22023'; end if;
    select id, title, price into _p from public.products
      where id = (_line->>'product_id')::uuid and published = true and stock_status <> 'out_of_stock';
    if not found then raise exception 'product_unavailable' using errcode = '22023'; end if;
    insert into public.order_items (order_id, product_id, title, quantity, unit_price, size, color)
    values (_order, _p.id, _p.title, _qty, _p.price, left(_line->>'size',20), left(_line->>'color',30));
    _total := _total + _p.price * _qty;
  end loop;

  -- Regime IOSS: até 150 € em artigos por remessa (EU_MAX_GOODS em src/lib/shipping.ts).
  if _max_goods is not null and _total > _max_goods then
    raise exception 'over_country_limit' using errcode = '22023';
  end if;

  update public.orders set total = _total + _shipping_cost, updated_at = now() where id = _order;
  return _order;
end $$;
-- create or replace mantém as permissões: só o servidor chega aqui, por place_verified_order.
revoke all on function public.place_order(jsonb, jsonb, text) from public, anon, authenticated;
