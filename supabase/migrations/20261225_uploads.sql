-- Videos de plus de 20 Mo (Telegram ne laisse pas un bot les relire) et GIF convertis par la
-- page d'envoi : /post et /postprog les deposent ici, le temps d'etre publies.
-- Espace prive, 50 Mo par fichier ; seul un lien signe permet d'y deposer ou d'y lire.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('uploads', 'uploads', false, 52428800, '{video/mp4,video/quicktime}') on conflict (id) do nothing;

create table if not exists public.uploads (
  id bigint generated always as identity primary key,   -- fichier : <id>.mp4
  kind text not null,                                   -- post | postp
  text text not null default '',
  media text not null default '',                       -- video d'origine chez Telegram, vide si le fichier depose doit y etre envoye
  gif boolean not null default false,
  done boolean not null default false,                  -- « C'est charge » deja traite
  keep_until timestamptz not null default now() + interval '3 hours',
  created_at timestamptz not null default now()
);
alter table public.uploads enable row level security;
revoke all on public.uploads from anon, authenticated;
grant select, insert, update, delete on public.uploads to service_role;

-- A effacer : delai passe, et plus aucun post en attente ne s'en sert (un post programme garde donc sa video).
create or replace function public.uploads_due() returns setof bigint language sql stable set search_path to '' as $$
  select u.id from public.uploads u where u.keep_until < now()
    and not exists (select 1 from public.publish_drafts d where d.photo_file_id like '%|up:' || u.id)
    and not exists (select 1 from public.scheduled_posts s where s.media like '%|up:' || u.id)
$$;
revoke all on function public.uploads_due() from public, anon, authenticated;
grant execute on function public.uploads_due() to service_role;

-- Toutes les 10 minutes, en SQL : la fonction n'est appelee que s'il y a un fichier a effacer.
select cron.schedule('uploads-cleanup', '*/10 * * * *', $job$
  select public.call_fn('upload', jsonb_build_object('clean', jsonb_agg(id))) from public.uploads_due() id having count(*) > 0
$job$);
