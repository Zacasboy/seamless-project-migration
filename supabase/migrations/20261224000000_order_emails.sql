-- Registo dos emails de confirmação da compra (após o pagamento) e de processamento.
-- Só acrescenta colunas. As encomendas pagas antes desta versão ficam marcadas, para que um aviso
-- repetido da Stripe não lhes envie agora uma confirmação antiga.
alter table public.orders
  add column if not exists paid_email_at timestamptz,
  add column if not exists processing_email_at timestamptz;

update public.orders
  set paid_email_at = coalesce(paid_at, updated_at)
  where paid_email_at is null and payment_status in ('paid', 'partially_refunded', 'refunded');
