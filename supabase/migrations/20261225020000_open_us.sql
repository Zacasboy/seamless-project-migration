-- Abre as entregas nos Estados Unidos, com os portes guardados no painel (14 €, sem IVA).
-- O cliente paga os direitos de importação à entrega; o checkout e os termos avisam.
-- Só abre se houver portes guardados. Para fechar: update ... set active = false where code = 'US'.
update public.shipping_countries set active = true, updated_at = now()
  where code = 'US' and cost is not null;
