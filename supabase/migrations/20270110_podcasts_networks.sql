-- Podcasts sur Threads, Facebook et X : ils refusent le son seul, chaque episode a donc sa video (fonction podcast, clip.ts).
-- nets : canaux choisis pour cet episode (sinon ceux du reglage pod_nets). clip : « wait » tant que la video est a faire, puis son fichier ; « none » si elle a echoue.
alter table public.podcasts add column if not exists nets integer, add column if not exists clip text;
update storage.buckets set file_size_limit = 31457280, allowed_mime_types = '{audio/mpeg,image/jpeg,video/mp4}' where id = 'podcasts';

-- Comme avant, et en plus : une video a faire.
select cron.schedule('podcast-steps', '* * * * *', $$
  select public.call_fn('podcast', jsonb_build_object('id', id)) from public.podcasts
  where (status in ('facts', 'write', 'translate', 'photo', 'voice_fr', 'voice_en') and (claimed_at is null or claimed_at < now() - interval '3 minutes'))
     or (status = 'ready' and sent is null and publish_at <= now() and publish_at > now() - interval '3 hours')
     or (status = 'ready' and clip = 'wait' and (claimed_at is null or claimed_at < now() - interval '3 minutes'))
$$);
