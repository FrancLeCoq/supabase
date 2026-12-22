-- Programme du 22/12/2026 : fin de Trump News et du Cocorico Fact, actu
-- F1/MotoGP a 18h05, nettoyage avance a 22h55 (heure de Paris).
select cron.unschedule(jobname) from cron.job
 where jobname in ('trump-morning-brief','trump-evening-brief','franc-did-you-know-1');

select cron.schedule('racing-news', '5 16,17 * * *', $cron$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '18:05' THEN
  PERFORM net.http_post(url := 'https://mubqtnqulpyehkgubhnh.supabase.co/functions/v1/racing', headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='cron_secret')), body := '{"action":"daily_news"}'::jsonb, timeout_milliseconds := 50000);
END IF; END $do$; $cron$);

select cron.schedule('chat-memory-cleanup', '55 20,21 * * *', $cron$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '22:55' THEN
  DELETE FROM public.chat_memory;
  DELETE FROM public.chat_reply_lock;
  DELETE FROM public.publish_drafts;
  DELETE FROM public.news_i18n  WHERE created_at < now() - interval '60 days';
  DELETE FROM public.gr_reminder WHERE created_at < now() - interval '60 days';
  PERFORM net.http_post(url := 'https://mubqtnqulpyehkgubhnh.supabase.co/functions/v1/nightly-cleanup', headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='cron_secret')), body := '{}'::jsonb, timeout_milliseconds := 50000);
END IF; END $do$; $cron$);
