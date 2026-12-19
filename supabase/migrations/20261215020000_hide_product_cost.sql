-- Segurança (fuga de dados): o custo de compra e o fornecedor de cada produto publicado estavam
-- visíveis a qualquer visitante pela API REST do Supabase (chave pública), revelando margens e
-- fornecedores. A loja pública passa a ler só as colunas de apresentação.
-- Os administradores (role authenticated) continuam a ver tudo; as tarefas do servidor usam a service role.
-- Não apaga dados. Reverter: grant select on public.products to anon;

revoke select on public.products from anon;
grant select (
  id, slug, title, description, price, category, gender, image_key, image_url, meta_title,
  meta_description, published, created_at, sku, garment_type, size_options, color_options,
  image_alt, stock_status, currency, is_demo, gallery, photo_cutouts
) on public.products to anon;
