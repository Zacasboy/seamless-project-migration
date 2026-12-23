-- Portes fixos de 2,99 € (IVA incluído) em cada encomenda, somados ao total na base de dados.
-- O valor também aparece na loja: SHIPPING_COST em src/lib/shipping.ts. Mudar nos dois sítios.
-- As encomendas anteriores ficam com portes a 0 e o total igual.
alter table public.orders
  add column if not exists shipping_cost numeric(12,2) not null default 0;

create or replace function public.place_order(_items jsonb, _shipping jsonb, _notes text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _uid uuid := auth.uid();
  _order uuid;
  _shipping_cost constant numeric(12,2) := 2.99;
  _total numeric(12,2) := _shipping_cost;
  _line jsonb;
  _p record;
  _qty int;
begin
  if _uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) = 0 or jsonb_array_length(_items) > 20 then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if jsonb_typeof(_shipping) <> 'object'
     or length(coalesce(_shipping->>'name','')) not between 2 and 120
     or length(coalesce(_shipping->>'address','')) not between 5 and 200
     or coalesce(_shipping->>'postal_code','') !~ '^\d{4}-\d{3}$'
     or length(coalesce(_shipping->>'city','')) not between 2 and 80
     or coalesce(_shipping->>'phone','') !~ '^\+?[0-9 ]{9,16}$' then
    raise exception 'invalid_shipping' using errcode = '22023';
  end if;
  if _notes is not null and length(_notes) > 1000 then raise exception 'invalid_notes' using errcode = '22023'; end if;
  if (select count(*) from public.orders where user_id = _uid and status = 'pending'
        and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'rate_limited' using errcode = '53400';
  end if;

  insert into public.orders (user_id, status, total, shipping_cost, currency, shipping, notes)
  values (_uid, 'pending', _total, _shipping_cost, 'EUR',
          jsonb_build_object(
            'name', left(_shipping->>'name',120), 'phone', left(_shipping->>'phone',16),
            'address', left(_shipping->>'address',200), 'postal_code', _shipping->>'postal_code',
            'city', left(_shipping->>'city',80), 'nif', left(coalesce(_shipping->>'nif',''),9)),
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

  update public.orders set total = _total, updated_at = now() where id = _order;
  return _order;
end $$;
revoke all on function public.place_order(jsonb, jsonb, text) from public, anon;
grant execute on function public.place_order(jsonb, jsonb, text) to authenticated;
