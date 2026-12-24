-- Grand nettoyage : une fois par semaine, le dimanche a 23h30 (Paris), au lieu de
-- chaque soir. Les actus publiees restent 30 jours en memoire (daily_news_log), pour
-- que l'anti-repetition (14 jours) n'oublie rien d'une semaine a l'autre.
-- Les posts programmes (scheduled_posts) ne sont jamais touches.
select cron.unschedule('night-cleanup');
select cron.schedule('weekly-cleanup', '30 21,22 * * 0', $job$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'ID HH24:MI') = '7 23:30' THEN
  DELETE FROM public.chat_memory;
  DELETE FROM public.chat_reply_lock;
  DELETE FROM public.publish_drafts;
  DELETE FROM public.admin_pending    WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.pending_connects WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.long_searches    WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.news_jobs        WHERE updated_at < now() - interval '3 hours';
  DELETE FROM public.model_pause      WHERE until < now();
  -- Memoire des actus : les sujets de plus de 30 jours
  DELETE FROM public.daily_news_log   WHERE created_at < now() - interval '30 days';
  -- Journal des envois, boutons de traduction et rappels de plus de 60 jours
  DELETE FROM public.automation_sent  WHERE day::date < current_date - 60;
  DELETE FROM public.news_i18n        WHERE created_at < now() - interval '60 days';
END IF; END $do$; $job$);
-- Le journal technique des taches grossit de 5 000 lignes par jour : lui seul reste purge chaque nuit.
select cron.schedule('cron-log-purge', '15 2 * * *', $job$delete from cron.job_run_details where start_time < now() - interval '2 days'$job$);
