-- Crypto Night (20h45) est remplace par la photo du soir, declenchee par le NAS.
select cron.unschedule('franc-crypto-night') where exists (select 1 from cron.job where jobname = 'franc-crypto-night');
