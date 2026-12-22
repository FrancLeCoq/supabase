-- Credit photo, memorise pour le recap du soir (seulement si la licence l'exige).
alter table public.daily_news_log add column if not exists image_credit text;

-- Tables vides ou perimees que plus aucune fonction n'utilise.
drop table if exists public.breaking_pending;
drop table if exists public.xtrend_pending;
drop table if exists public.franc_mc_snap;   -- /franc compare a franc_market

-- Doublon inactif de spicy-remind / spicy-enforce, avec une cle en clair.
select cron.unschedule(jobname) from cron.job where jobname = 'daily-holders-recheck';
delete from cron.job_run_details where command ~ '[0-9]{8,}:[A-Za-z0-9_-]{30,}';

-- Nettoyage de 22h55.
select cron.schedule('chat-memory-cleanup', '55 20,21 * * *', $cron$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '22:55' THEN
  DELETE FROM public.chat_memory;
  DELETE FROM public.chat_reply_lock;
  DELETE FROM public.publish_drafts;
  DELETE FROM public.news_i18n   WHERE created_at < now() - interval '60 days';
  DELETE FROM public.gr_reminder WHERE created_at < now() - interval '60 days';
  DELETE FROM public.long_searches WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.model_pause WHERE until < now();
  DELETE FROM cron.job_run_details WHERE start_time < now() - interval '7 days';
END IF; END $do$; $cron$);
