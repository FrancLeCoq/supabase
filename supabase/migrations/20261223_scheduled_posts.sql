-- /postprog : posts prepares a l'avance. Jamais touches par le nettoyage de 23h30 ;
-- une ligne disparait une fois publiee, ou annulee par /postlist.
create table if not exists public.scheduled_posts (
  id         bigint generated always as identity primary key,
  text       text        not null default '',   -- texte d'origine
  media      text        not null default '',   -- photo Telegram, "video:ID" ou "animation:ID"
  places     int         not null default 0,    -- cases cochees (PLACES de post.ts)
  home       text        not null default 'fr' check (home in ('en', 'fr')),
  en         text,                              -- textes prets (HTML), null tant que le choix n'est pas fini
  fr         text,
  publish_at timestamptz,                       -- null = date a choisir
  claimed_at timestamptz,                       -- envoi commence : empeche une double publication
  error      text,
  created_at timestamptz not null default now()
);
alter table public.scheduled_posts enable row level security;
revoke all on public.scheduled_posts from anon, authenticated;
-- La fonction reserve la ligne elle-meme : un appel perdu est refait la minute suivante.
select cron.schedule('scheduled-posts', '* * * * *', $cron$
  select public.call_fn('post-prog', jsonb_build_object('id', id)) from public.scheduled_posts
  where publish_at <= now() and claimed_at is null
$cron$);
