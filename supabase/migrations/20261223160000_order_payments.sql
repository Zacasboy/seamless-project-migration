-- Pagamento online (Stripe). O estado do pagamento é separado do estado da encomenda:
-- "Paga" não quer dizer "confirmada", porque a disponibilidade ainda é validada à mão.
-- Só acrescenta colunas. Os clientes continuam sem permissão para alterar encomendas (RLS).
alter table public.orders
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists stripe_session_id text,
  add column if not exists stripe_payment_intent_id text,
  add column if not exists paid_at timestamptz;

alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid', 'processing', 'paid', 'failed', 'partially_refunded', 'refunded'));

create unique index if not exists orders_stripe_session_id_key
  on public.orders (stripe_session_id) where stripe_session_id is not null;
