-- /delete : supprimer une actu publiee depuis moins de 48 h.
-- off_site : retiree du site web, alors que son message Telegram reste.
alter table public.news_i18n add column if not exists off_site boolean not null default false;
-- Liste affichee au owner, gardee pour que le bouton supprime exactement ce qui a ete montre.
-- Effacee au /delete suivant, apres un jour.
create table if not exists public.delete_lists (
  id         bigint generated always as identity primary key,
  data       jsonb       not null,
  created_at timestamptz not null default now()
);
alter table public.delete_lists enable row level security;
revoke all on public.delete_lists from anon, authenticated;
