-- Entregas na União Europeia, preparadas mas fechadas: só Portugal fica ativo.
-- Portes, taxa de IVA e abertura de cada país passam a estar nesta tabela, e place_order lê-os daqui.
-- As encomendas sem país (as antigas e as do código anterior) continuam a ser de Portugal.
-- Só acrescenta: não altera nem apaga encomendas.
create table if not exists public.shipping_countries (
  code text primary key check (code ~ '^[A-Z]{2}$'),
  cost numeric(12,2) check (cost between 0 and 200),
  vat_rate numeric(4,2) not null check (vat_rate between 0 and 50),
  active boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint shipping_countries_active_needs_cost check (not active or cost is not null)
);

alter table public.shipping_countries enable row level security;
drop policy if exists "public read" on public.shipping_countries;
create policy "public read" on public.shipping_countries for select to anon, authenticated using (true);
drop policy if exists "admin update" on public.shipping_countries;
create policy "admin update" on public.shipping_countries for update to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
revoke all on public.shipping_countries from anon, authenticated;
grant select on public.shipping_countries to anon, authenticated;
-- O painel muda os portes; abrir um país e mudar o IVA faz-se por migration.
grant update (cost, updated_at) on public.shipping_countries to authenticated;
grant all on public.shipping_countries to service_role;

-- Taxas normais de IVA em dezembro de 2026.
insert into public.shipping_countries (code, cost, vat_rate, active) values
  ('PT', 2.99, 23, true),
  ('AT', null, 20, false),
  ('BE', null, 21, false),
  ('BG', null, 20, false),
  ('CY', null, 19, false),
  ('CZ', null, 21, false),
  ('DE', null, 19, false),
  ('DK', null, 25, false),
  ('EE', null, 24, false),
  ('ES', null, 21, false),
  ('FI', null, 25.5, false),
  ('FR', null, 20, false),
  ('GR', null, 24, false),
  ('HR', null, 25, false),
  ('HU', null, 27, false),
  ('IE', null, 23, false),
  ('IT', null, 22, false),
  ('LT', null, 21, false),
  ('LU', null, 17, false),
  ('LV', null, 21, false),
  ('MT', null, 18, false),
  ('NL', null, 21, false),
  ('PL', null, 23, false),
  ('RO', null, 21, false),
  ('SE', null, 25, false),
  ('SI', null, 22, false),
  ('SK', null, 23, false)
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
  _shipping_cost numeric(12,2);
  _total numeric(12,2) := 0;
  _line jsonb;
  _p record;
  _qty int;
begin
  if _uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) = 0 or jsonb_array_length(_items) > 20 then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  select cost into _shipping_cost from public.shipping_countries where code = _country and active;
  if not found then raise exception 'country_unavailable' using errcode = '22023'; end if;
  if jsonb_typeof(_shipping) <> 'object'
     or length(coalesce(_shipping->>'name','')) not between 2 and 120
     or length(coalesce(_shipping->>'address','')) not between 5 and 200
     or coalesce(_shipping->>'postal_code','') !~
        (case when _country = 'PT' then '^\d{4}-\d{3}$' else '^[A-Za-z0-9][A-Za-z0-9 -]{2,11}$' end)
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
  values (_uid, 'pending', _shipping_cost, _shipping_cost, 'EUR',
          jsonb_build_object(
            'name', left(_shipping->>'name',120), 'phone', left(_shipping->>'phone',17),
            'address', left(_shipping->>'address',200), 'postal_code', _shipping->>'postal_code',
            'city', left(_shipping->>'city',80), 'country', _country,
            'nif', left(coalesce(_shipping->>'nif',''),9)),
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
  if _country <> 'PT' and _total > 150 then
    raise exception 'over_country_limit' using errcode = '22023';
  end if;

  update public.orders set total = _total + _shipping_cost, updated_at = now() where id = _order;
  return _order;
end $$;
-- create or replace mantém as permissões: só o servidor chega aqui, por place_verified_order.
revoke all on function public.place_order(jsonb, jsonb, text) from public, anon, authenticated;
