-- Podcasts : trois points du jour (matin 8h00, midi 12h00, soir 18h30) et ceux du owner (/podcast). Fonction « podcast ».
-- status : facts -> write -> (review, podcast du owner) -> translate -> (photo) -> voice_fr -> voice_en -> (listen) -> ready ; failed, cancelled.
-- fr, en : { title, summary, script, audio, seconds, photo }. Lisibles sur le site une fois « ready » et publish_at passe.
create table if not exists public.podcasts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('morning', 'midday', 'evening', 'special')),
  status text not null default 'facts',
  subject text not null default '',
  target int not null default 90,
  facts text not null default '',
  fr jsonb not null default '{}',
  en jsonb not null default '{}',
  note text not null default '',
  tries int not null default 0,
  claimed_at timestamptz,
  publish_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists podcasts_publish_at on public.podcasts (publish_at);
alter table public.podcasts enable row level security;
revoke all on public.podcasts from anon, authenticated;
grant select, insert, update, delete on public.podcasts to service_role;

-- Sons et images des podcasts : lisibles par leur adresse (avec une part tiree au sort), sans liste publique.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('podcasts', 'podcasts', true, 10485760, '{audio/mpeg,image/jpeg}') on conflict (id) do nothing;

-- Une etape reste a faire : la fonction est appelee. Une execution coupee est reprise au bout de 3 minutes.
select cron.schedule('podcast-steps', '* * * * *', $$
  select public.call_fn('podcast', jsonb_build_object('id', id)) from public.podcasts
  where status in ('facts', 'write', 'translate', 'photo', 'voice_fr', 'voice_en') and (claimed_at is null or claimed_at < now() - interval '3 minutes')
$$);
select cron.schedule('podcast-clean', '20 2 * * *', $$select public.call_fn('podcast', '{"clean":true}'::jsonb)$$);

-- Les trois points du jour, heure de Paris : ouverts 45 min avant d'etre visibles sur le site (8h00, 12h00, 18h30).
select cron.schedule('podcast-morning', '15 5,6 * * *', $$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '07:15' THEN PERFORM public.call_fn('podcast', '{"kind":"morning"}'::jsonb); END IF; END $do$;$$);
select cron.schedule('podcast-midday', '15 9,10 * * *', $$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '11:15' THEN PERFORM public.call_fn('podcast', '{"kind":"midday"}'::jsonb); END IF; END $do$;$$);
select cron.schedule('podcast-evening', '45 15,16 * * *', $$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '17:45' THEN PERFORM public.call_fn('podcast', '{"kind":"evening"}'::jsonb); END IF; END $do$;$$);
