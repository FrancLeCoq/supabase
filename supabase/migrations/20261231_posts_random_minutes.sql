-- Posts automatiques : chacun part 1 a 15 minutes apres son creneau, au hasard chaque jour,
-- pour ne plus tomber toujours a la meme minute. Le creneau depose l'appel dans la file
-- social_queue ; le cron "social-queue", chaque minute, le lance a l'heure tiree au sort.
alter table public.social_queue drop constraint social_queue_fn_check;
alter table public.social_queue add constraint social_queue_fn_check check (fn in ('threads', 'facebook', 'buffer',
  'daily-world', 'daily-crypto', 'daily-pump', 'daily-general', 'daily-hot', 'racing', 'hot-wings'));

create or replace function public.call_fn_soon(p_fn text, p_body jsonb) returns timestamptz
language sql set search_path = '' as $$
  insert into public.social_queue (fn, body, publish_at)
  values (p_fn, p_body, date_trunc('minute', now()) + (1 + floor(random() * 15))::int * interval '1 minute')
  returning publish_at
$$;
revoke all on function public.call_fn_soon(text, jsonb) from public, anon, authenticated;
grant execute on function public.call_fn_soon(text, jsonb) to service_role;

select cron.alter_job(jobid, command := replace(command, 'public.call_fn(', 'public.call_fn_soon('))
from cron.job where command like '%public.call_fn(%' and jobname in (
  'world-morning', 'world-eco', 'world-midday', 'world-tech', 'world-evening', 'fr-morning', 'fr-eu', 'fr-evening',
  'franc-gm', 'franc-crypto-midi', 'franc-news', 'daily-fact-pump-morning', 'daily-fact-pump', 'racing-news',
  'franc-gm-joke', 'franc-gn', 'hot-morning', 'hot-midday', 'hot-evening');

-- Le rapport du soir attend le "Bonne nuit" (22h31 a 22h45).
select cron.alter_job(jobid, schedule := '55 20,21 * * *', command := replace(command, '22:40', '22:55'))
from cron.job where jobname = 'daily-report-a';

-- Photos Hot Wings du NAS : gardees dans l'espace prive jusqu'a leur minute.
update storage.buckets set allowed_mime_types = '{video/mp4,video/quicktime,image/jpeg}' where id = 'uploads';
