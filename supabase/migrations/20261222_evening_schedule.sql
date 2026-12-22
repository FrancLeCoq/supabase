-- Fin de journee (heure de Paris) : 18h55 course, 19h50 Crypto Evening,
-- 20h45 Cocorico du Soir, 21h40 photo Hot Wings (NAS). World Roost Nuit supprime.
do $$
declare j record;
begin
  for j in select * from (values ('racing-news', '55 16,17 * * *', '18:05', '18:55'), ('franc-news', '50 17,18 * * *', '18:55', '19:50'),
    ('fr-evening', '45 18,19 * * *', '19:50', '20:45')) as t(name, cron, old, new) loop
    perform cron.alter_job(c.jobid, schedule := j.cron, command := replace(c.command, quote_literal(j.old), quote_literal(j.new)))
      from cron.job c where c.jobname = j.name;
  end loop;
  perform cron.unschedule(jobname) from cron.job where jobname = 'world-night';
end $$;
