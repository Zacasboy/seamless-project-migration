-- Envio das encomendas: transportadora, número de seguimento e registo do email enviado ao cliente.
-- Só acrescenta colunas. Os clientes leem-nas nas suas encomendas, mas continuam sem permissão
-- para as alterar (RLS).
alter table public.orders
  add column if not exists carrier text,
  add column if not exists tracking_number text,
  add column if not exists tracking_url text,
  add column if not exists shipped_at timestamptz,
  add column if not exists shipped_email_at timestamptz;

alter table public.orders drop constraint if exists orders_tracking_check;
alter table public.orders add constraint orders_tracking_check check (
  (carrier is null or length(carrier) <= 60)
  and (tracking_number is null or tracking_number ~ '^[A-Za-z0-9-]{4,40}$')
  and (tracking_url is null or (length(tracking_url) <= 500 and tracking_url ~ '^https://'))
);
