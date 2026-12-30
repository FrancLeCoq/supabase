-- Nouveaux horaires (heure de Paris), le reste ne bouge pas :
--   07:00 Bonjour | 08:50 World Roost, matin | 14:20 actu F1 / MotoGP | 18:55 photo Hot Wings (NAS, gardee par hot-wings)
select cron.alter_job(jobid, schedule := '0 5,6 * * *', command := replace(command, '''08:50''', '''07:00''')) from cron.job where jobname = 'franc-gm-joke';
select cron.alter_job(jobid, schedule := '50 6,7 * * *', command := replace(command, '''07:00''', '''08:50''')) from cron.job where jobname = 'world-morning';
select cron.alter_job(jobid, schedule := '20 12,13 * * *', command := replace(command, '''18:55''', '''14:20''')) from cron.job where jobname = 'racing-news';

-- Site web : la photo de chaque actu, titree en francais et en anglais (file_id Telegram).
alter table public.news_i18n add column if not exists photos jsonb;

-- Les actus (texte, traduction, photos) sont effacees 72 h apres leur publication, au lieu de 60 jours.
-- daily_news_log reste a 7 jours : c'est la memoire qui evite de redire la meme chose.
select cron.alter_job(jobid, command := replace(replace(command,
  'Journal des envois et boutons de traduction des actus : 60 jours', 'Actus et leurs traductions : 72 h, comme le site (site-feed). Journal des envois : 60 jours'),
  'FROM public.news_i18n        WHERE created_at < now() - interval ''60 days''', 'FROM public.news_i18n        WHERE created_at < now() - interval ''72 hours'''))
from cron.job where jobname = 'night-cleanup';
