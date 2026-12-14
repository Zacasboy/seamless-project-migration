-- Business Intelligence: ponderações e escolhas guardadas pelo painel (SWOT, BCG, idade, política).
-- Só administradores leem e escrevem. Só acrescenta; não apaga dados.
create table if not exists public.bi_settings (
  key text primary key check (key in ('analysis')),
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.bi_settings enable row level security;

drop policy if exists "admin all" on public.bi_settings;
create policy "admin all" on public.bi_settings for all to authenticated
  using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

grant select, insert, update on public.bi_settings to authenticated;
