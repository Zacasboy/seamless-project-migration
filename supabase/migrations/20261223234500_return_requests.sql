-- Pedidos de devolução feitos pelo cliente dentro da encomenda, com vídeo e fotografias.
-- Só acrescenta: uma tabela, uma coluna em orders, um gatilho e um espaço privado de ficheiros.
-- Aplicar ANTES de publicar o código que a usa.
-- Reverter: drop table public.return_requests; drop trigger orders_delivered_at on public.orders;
--           drop function public.set_order_delivered_at(); alter table public.orders drop column delivered_at;

-- Data da entrega: o prazo de 14 dias para desistir conta a partir dela.
alter table public.orders add column if not exists delivered_at timestamptz;

create or replace function public.set_order_delivered_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' then
    new.delivered_at := coalesce(new.delivered_at, now());
  elsif new.status <> 'delivered' then
    new.delivered_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_delivered_at on public.orders;
create trigger orders_delivered_at before update of status on public.orders
  for each row execute function public.set_order_delivered_at();

create table if not exists public.return_requests (
  id uuid primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  user_id uuid not null,
  kind text not null check (kind in ('withdrawal', 'defective', 'wrong_item')),
  status text not null default 'open'
    check (status in ('open', 'accepted', 'received', 'refunded', 'replaced', 'rejected')),
  customer_name text not null check (char_length(customer_name) between 2 and 120),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0),
  description text check (char_length(description) <= 2000),
  evidence text[] not null default '{}',
  no_video boolean not null default false,
  -- Resposta da loja. O cliente vê-a na conta.
  reply text check (char_length(reply) <= 2000),
  receipt_email_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists return_requests_order_id_idx on public.return_requests (order_id);
create index if not exists return_requests_user_id_idx on public.return_requests (user_id);

alter table public.return_requests enable row level security;

-- O cliente só lê os seus. Os pedidos são criados pelo servidor (service role), que confirma a encomenda.
revoke all on public.return_requests from anon, authenticated;
grant select, update on public.return_requests to authenticated;
grant all on public.return_requests to service_role;

create policy "own return requests read" on public.return_requests
  for select to authenticated using (user_id = (select auth.uid()));
create policy "admin reads return requests" on public.return_requests
  for select to authenticated using (public.has_role((select auth.uid()), 'admin'));
create policy "admin updates return requests" on public.return_requests
  for update to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));
create policy "mfa: admin read" on public.return_requests as restrictive
  for select to authenticated using (user_id = (select auth.uid()) or public.admin_mfa_ok());
create policy "mfa: admin update" on public.return_requests as restrictive
  for update to authenticated using (public.admin_mfa_ok()) with check (public.admin_mfa_ok());

-- Vídeos e fotografias dos clientes: espaço privado, sem políticas. O cliente envia e o painel lê
-- com endereços temporários criados pelo servidor. 50 MB é o máximo por ficheiro no plano Free.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('return-evidence', 'return-evidence', false, 52428800,
  array['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp',
        'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;
