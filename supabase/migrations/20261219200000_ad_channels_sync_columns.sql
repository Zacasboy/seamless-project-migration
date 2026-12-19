-- Colunas usadas pela sincronização das contas de anúncios (já existem em produção; idempotente).
alter table public.ad_channels add column if not exists external_account_id text;
alter table public.ad_channels add column if not exists tracking_id text;
alter table public.ad_channels add column if not exists last_synced_at timestamptz;
alter table public.ad_channels add column if not exists last_sync_status text not null default 'not_configured';
