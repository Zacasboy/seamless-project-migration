-- Medição própria da loja: canal, campanha, dispositivo e ações (sem cookies nem dados pessoais).
alter table public.page_views
  add column if not exists session_id uuid,
  add column if not exists event text not null default 'view',
  add column if not exists channel text,
  add column if not exists source text,
  add column if not exists medium text,
  add column if not exists campaign text,
  add column if not exists landing boolean not null default false,
  add column if not exists device text,
  add column if not exists value numeric(10,2);

alter table public.page_views drop constraint if exists page_views_event_check;
alter table public.page_views add constraint page_views_event_check check (
  event in ('view','cart','checkout','order')
  and (channel is null or length(channel) <= 40)
  and (source is null or length(source) <= 80)
  and (medium is null or length(medium) <= 60)
  and (campaign is null or length(campaign) <= 120)
  and (device is null or device in ('mobile','tablet','desktop'))
  and (value is null or (value >= 0 and value < 100000))
);

create index if not exists page_views_created_at_idx on public.page_views (created_at desc);
create index if not exists page_views_session_idx on public.page_views (session_id);

notify pgrst, 'reload schema';
