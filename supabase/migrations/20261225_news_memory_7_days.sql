-- Memoire anti-repetition des actus : 7 jours glissants au lieu de 14.
-- Meme tache de nuit, seule la duree de daily_news_log change.
select cron.schedule('night-cleanup', '15 2 * * *', $job$
  -- Actus publiees (anti-repetition) : 7 jours, comme MEMORY_DAYS dans _shared/publish.ts
  DELETE FROM public.daily_news_log   WHERE created_at < now() - interval '7 days';
  -- Brouillons et conversations : 14 jours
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
