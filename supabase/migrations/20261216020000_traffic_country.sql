-- País do visitante no tráfego (só o código ISO de 2 letras; sem cidade, distrito nem IP).
alter table public.page_views add column if not exists country text;

alter table public.page_views drop constraint if exists page_views_country_check;
alter table public.page_views add constraint page_views_country_check check (country is null or country ~ '^[A-Z]{2}$');

notify pgrst, 'reload schema';
