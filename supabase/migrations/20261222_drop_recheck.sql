-- La verification quotidienne du Golden Rooster n'existe plus : sa table de
-- rappels (vide) et sa ligne dans le nettoyage de 23h30 disparaissent.
select cron.alter_job(jobid, command := regexp_replace(command, '\n[^\n]*public\.gr_reminder[^\n]*', ''))
from cron.job where jobname = 'night-cleanup';
drop table if exists public.gr_reminder;
