-- Post fun du jour : proposition privee au owner, 18h25 a Paris (ete comme hiver). Pas partie : nouvel essai a 18h32, puis 18h40.
select cron.schedule('fun-post', '25,32,40 16,17 * * *', $cron$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') IN ('18:25','18:32','18:40')
  AND NOT EXISTS (SELECT 1 FROM public.automation_sent WHERE job_key = 'fun-post' AND day = (now() at time zone 'utc')::date) THEN
  PERFORM public.call_fn('trends', '{"kind":"fun","daily":true}'::jsonb);
END IF; END $do$; $cron$);
