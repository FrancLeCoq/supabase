-- Post fun : plus d'envoi automatique, le owner tape /fun.
select cron.unschedule(jobid) from cron.job where jobname = 'fun-post';

-- Post X (/x) : articles trouves et images deja proposees, pour le bouton « Ajout média ».
alter table public.publish_drafts add column if not exists sources jsonb;
