-- Tema "editorial" da loja: acrescenta o valor aceite na definição do tema.
alter table public.store_settings drop constraint if exists store_settings_theme_value;
alter table public.store_settings add constraint store_settings_theme_value
  check (key <> 'theme' or value in ('"ficha"'::jsonb, '"pedra"'::jsonb, '"pedra-ficha"'::jsonb, '"editorial"'::jsonb));
