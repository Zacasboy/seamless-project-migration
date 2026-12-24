-- Segurança: fecha o que uma conta de cliente (qualquer pessoa se pode registar) ainda conseguia pela
-- API REST do Supabase, e uma escrita de administrador que não pedia a verificação em dois passos.
-- Não altera nem apaga dados.

-- 1. Custo e fornecedor dos produtos. A migration 20261215020000 escondeu-os dos visitantes, mas uma
-- conta de cliente continuava a lê-los. A loja lê os produtos sempre como visitante (publicClient),
-- por isso a leitura com sessão iniciada fica só para administradores com dois passos confirmados
-- (a política "admin write" dá-lhes o acesso).
-- Reverter: drop policy "mfa: admin read" on public.products;
--           alter policy "public read published" on public.products to public;
alter policy "public read published" on public.products to anon;
drop policy if exists "mfa: admin read" on public.products;
create policy "mfa: admin read" on public.products as restrictive for select to authenticated
  using ((select public.admin_mfa_ok()));

-- 2. Referências dos artigos nos fornecedores: a loja já não usa esta função.
-- Reverter: grant execute on function public.order_supplier_refs(uuid[]) to authenticated;
revoke execute on function public.order_supplier_refs(uuid[]) from public, anon, authenticated;
grant execute on function public.order_supplier_refs(uuid[]) to service_role;

-- 3. Perfil: um cliente podia trocar o email do seu perfil pelo de outra pessoa. O painel procura por
-- esse email quando se dá acesso de administrador, e podia dá-lo à conta errada. Só o telefone é editável;
-- o email continua a ser copiado da conta pelo trigger on_auth_user_email_updated.
-- Reverter: grant update on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (phone) on public.profiles to authenticated;

-- 4. Portes por país: faltava exigir os dois passos, como nas restantes tabelas do painel.
-- Reverter: drop policy "mfa: admin update" on public.shipping_countries;
drop policy if exists "mfa: admin update" on public.shipping_countries;
create policy "mfa: admin update" on public.shipping_countries as restrictive for update to authenticated
  using ((select public.admin_mfa_ok())) with check ((select public.admin_mfa_ok()));
