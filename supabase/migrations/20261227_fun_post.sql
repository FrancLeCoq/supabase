-- Post fun du jour : proposition privee au owner, 18h25 a Paris (ete comme hiver).
select cron.schedule('fun-post', '25 16,17 * * *', $cron$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '18:25' THEN
  PERFORM public.call_fn('trends', '{"kind":"fun"}'::jsonb);
END IF; END $do$; $cron$);
