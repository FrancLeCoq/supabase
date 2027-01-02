-- Podcasts : 07h00, 14h00 et 22h30 (heure de Paris), prepares 45 min avant, a la place du bonjour et de la bonne nuit du General.
-- tall : video verticale de l'episode, pour Instagram et TikTok. rich : sons d'un message Telegram a deux lecteurs, repris par le bouton de traduction.
alter table public.podcasts add column if not exists tall text;
alter table public.news_i18n add column if not exists rich jsonb;

select cron.unschedule(jobname) from cron.job where jobname in ('franc-gm-joke', 'franc-gn');

select cron.schedule('podcast-morning', '15 4,5 * * *', $c$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '06:15' THEN PERFORM public.call_fn('podcast', '{"kind":"morning"}'::jsonb); END IF; END $do$;$c$);
select cron.schedule('podcast-midday', '15 11,12 * * *', $c$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '13:15' THEN PERFORM public.call_fn('podcast', '{"kind":"midday"}'::jsonb); END IF; END $do$;$c$);
select cron.schedule('podcast-evening', '45 19,20 * * *', $c$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '21:45' THEN PERFORM public.call_fn('podcast', '{"kind":"evening"}'::jsonb); END IF; END $do$;$c$);

select cron.schedule('podcast-steps', '* * * * *', $c$
  select public.call_fn('podcast', jsonb_build_object('id', id)) from public.podcasts
  where (status in ('facts', 'write', 'translate', 'photo', 'voice_fr', 'voice_en') and (claimed_at is null or claimed_at < now() - interval '3 minutes'))
     or (status = 'ready' and sent is null and publish_at <= now() and publish_at > now() - interval '3 hours')
     or (status = 'ready' and 'wait' in (clip, tall) and (claimed_at is null or claimed_at < now() - interval '3 minutes'))
$c$);
