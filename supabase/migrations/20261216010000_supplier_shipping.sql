-- Portes do fornecedor: custo de envio para Portugal de 1 unidade (opção mais barata),
-- guardado na importação e atualizável no painel. Fica na ligação ao fornecedor, que só os
-- administradores leem (a loja pública não vê custos nem fornecedores).
-- Só acrescenta colunas; não apaga dados.
alter table public.product_supplier_links
  add column if not exists shipping_cost numeric(12,2) check (shipping_cost is null or shipping_cost >= 0),
  add column if not exists shipping_currency text,
  add column if not exists shipping_method text,
  add column if not exists shipping_days_min integer,
  add column if not exists shipping_days_max integer,
  add column if not exists shipping_checked_at timestamptz;

comment on column public.product_supplier_links.shipping_cost is
  'Portes do fornecedor para PT, 1 unidade, opção mais barata (0 = grátis), na moeda shipping_currency.';
