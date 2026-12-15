-- Manequim 3D: revisão da representação de cada produto (tipo, corte, material e estado).
-- O estado «verificado» só existe aqui, decidido por um administrador; o sistema nunca o atribui sozinho.
-- Só administradores (com MFA) leem e escrevem. Só acrescenta uma tabela; não altera dados existentes.
-- Reverter: drop table public.garment_reviews;
create table if not exists public.garment_reviews (
  product_id uuid primary key references public.products(id) on delete cascade,
  status text not null default 'aproximado' check (status in ('verificado', 'aproximado', 'precisa_revisao')),
  kind text,
  fit text,
  material text,
  flags text[] not null default '{}',
  note text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.garment_reviews enable row level security;

drop policy if exists "admin all" on public.garment_reviews;
create policy "admin all" on public.garment_reviews for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "mfa: admin" on public.garment_reviews;
create policy "mfa: admin" on public.garment_reviews as restrictive for all to authenticated
  using (public.admin_mfa_ok()) with check (public.admin_mfa_ok());

grant select, insert, update, delete on public.garment_reviews to authenticated;
