-- Post fun : plus d'envoi automatique, le owner tape /fun.
select cron.unschedule(jobid) from cron.job where jobname = 'fun-post';

-- Actus a publier : articles trouves et images deja proposees, pour l'etape « avec image ».
alter table public.publish_drafts add column if not exists sources jsonb;
