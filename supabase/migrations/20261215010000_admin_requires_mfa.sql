-- Segurança: o acesso de administrador à base de dados passa a exigir a verificação em dois passos.
--
-- Até aqui só o painel e as funções do servidor pediam o nível "aal2". Quem tivesse a palavra-passe
-- do administrador (credential stuffing, phishing, keylogger) podia entrar só com ela e ler ou alterar
-- clientes, encomendas e produtos diretamente pela API REST do Supabase, sem passar pelo painel.
--
-- Estas políticas RESTRITIVAS somam-se às existentes (AND): um administrador sem "aal2" no token
-- passa a ser tratado como um visitante comum. Clientes normais não são afetados.
-- Só acrescenta políticas; não apaga dados. Reverter: drop das políticas "mfa: …" e da função.
-- O painel continua a funcionar: decide se é administrador com has_role() (inalterada) e só depois
-- pede o código; place_order e as tarefas agendadas (service role) não passam por estas políticas.

create or replace function public.admin_mfa_ok()
returns boolean
language sql
stable
set search_path = public
as $$
  select not public.has_role(auth.uid(), 'admin')
      or coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

revoke all on function public.admin_mfa_ok() from public;
grant execute on function public.admin_mfa_ok() to anon, authenticated, service_role;

do $$
declare
  t text;
begin
  -- Tabelas só de administração: tudo exige MFA para administradores.
  foreach t in array array[
    'ad_channels', 'agent_actions', 'agent_memory', 'agent_plans', 'agent_runs', 'agent_settings',
    'bi_settings', 'customers', 'marketing_content', 'opportunity_findings',
    'product_supplier_links', 'suppliers', 'supplier_credentials'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "mfa: admin" on public.%I', t);
      execute format(
        'create policy "mfa: admin" on public.%I as restrictive for all to authenticated
           using (public.admin_mfa_ok()) with check (public.admin_mfa_ok())', t);
    end if;
  end loop;

  -- Tabelas com linhas próprias de cada utilizador: o administrador sem MFA continua a VER as suas
  -- (página "A minha conta"), mas qualquer escrita de administrador exige MFA.
  -- Para clientes normais admin_mfa_ok() é sempre verdadeiro, por isso nada muda para eles.
  foreach t in array array['orders', 'saved_outfits', 'email_change_requests', 'user_roles', 'profiles', 'order_items'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "mfa: admin read" on public.%I', t);
      execute format('drop policy if exists "mfa: admin insert" on public.%I', t);
      execute format('drop policy if exists "mfa: admin update" on public.%I', t);
      execute format('drop policy if exists "mfa: admin delete" on public.%I', t);
      execute format(
        'create policy "mfa: admin read" on public.%I as restrictive for select to authenticated using (%s)',
        t,
        case t
          when 'profiles' then 'id = auth.uid() or public.admin_mfa_ok()'
          when 'order_items' then 'public.admin_mfa_ok() or exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = auth.uid())'
          else 'user_id = auth.uid() or public.admin_mfa_ok()'
        end);
      execute format(
        'create policy "mfa: admin insert" on public.%I as restrictive for insert to authenticated
           with check (public.admin_mfa_ok())', t);
      execute format(
        'create policy "mfa: admin update" on public.%I as restrictive for update to authenticated
           using (public.admin_mfa_ok()) with check (public.admin_mfa_ok())', t);
      execute format(
        'create policy "mfa: admin delete" on public.%I as restrictive for delete to authenticated
           using (public.admin_mfa_ok())', t);
    end if;
  end loop;

  -- Leitura de estatísticas de visitas: só com MFA (o registo de visitas continua livre).
  drop policy if exists "mfa: admin read" on public.page_views;
  create policy "mfa: admin read" on public.page_views as restrictive for select to authenticated
    using (public.admin_mfa_ok());

  -- Conteúdo da loja (leitura pública): só as escritas exigem MFA.
  foreach t in array array[
    'products', 'collections', 'collection_items', 'editorial_outfits', 'editorial_outfit_items', 'store_settings'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "mfa: admin insert" on public.%I', t);
      execute format('drop policy if exists "mfa: admin update" on public.%I', t);
      execute format('drop policy if exists "mfa: admin delete" on public.%I', t);
      execute format(
        'create policy "mfa: admin insert" on public.%I as restrictive for insert to authenticated
           with check (public.admin_mfa_ok())', t);
      execute format(
        'create policy "mfa: admin update" on public.%I as restrictive for update to authenticated
           using (public.admin_mfa_ok()) with check (public.admin_mfa_ok())', t);
      execute format(
        'create policy "mfa: admin delete" on public.%I as restrictive for delete to authenticated
           using (public.admin_mfa_ok())', t);
    end if;
  end loop;
end $$;
