-- Brouillons a valider par le owner (actus a la demande). L'image n'est pas
-- stockee : photo_file_id designe la copie deja hebergee par Telegram.
create table if not exists public.publish_drafts (
  id            bigint generated always as identity primary key,
  en            text        not null,
  fr            text        not null,
  html          boolean     not null default true,
  home          text        not null default 'en' check (home in ('en','fr')),
  thread_id     bigint      not null,
  photo_file_id text,
  pin           boolean     not null default false,
  log_slot      text,
  log_text      text,
  claimed_at    timestamptz,   -- pose au clic : empeche une double publication
  created_at    timestamptz not null default now()
);
alter table public.publish_drafts enable row level security;  -- service_role only

-- Lien (URL seule) de la photo d'article, reutilisee par le recap du soir.
alter table public.daily_news_log add column if not exists image_url text;
