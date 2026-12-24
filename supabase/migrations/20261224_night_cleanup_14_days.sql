-- Nettoyage chaque nuit (02h15 UTC) au lieu du dimanche : 14 jours glissants.
-- Remplace weekly-cleanup et cron-log-purge. Les posts programmes ne sont jamais touches.
select cron.unschedule('weekly-cleanup');
select cron.unschedule('cron-log-purge');
select cron.schedule('night-cleanup', '15 2 * * *', $job$
  -- Actus publiees (anti-repetition), brouillons et conversations : 14 jours
  DELETE FROM public.daily_news_log   WHERE created_at < now() - interval '14 days';
  DELETE FROM public.publish_drafts   WHERE created_at < now() - interval '14 days';
  DELETE FROM public.chat_memory      WHERE created_at < now() - interval '14 days';
  -- Restes techniques
  DELETE FROM public.chat_reply_lock  WHERE scheduled_at < now() - interval '1 hour';
  DELETE FROM public.admin_pending    WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.pending_connects WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.long_searches    WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.news_jobs        WHERE updated_at < now() - interval '3 hours';
  DELETE FROM public.model_pause      WHERE until < now();
  DELETE FROM cron.job_run_details    WHERE start_time < now() - interval '2 days';
  -- Journal des envois et boutons de traduction des actus : 60 jours
  DELETE FROM public.automation_sent  WHERE day::date < current_date - 60;
  DELETE FROM public.news_i18n        WHERE created_at < now() - interval '60 days';
$job$);
