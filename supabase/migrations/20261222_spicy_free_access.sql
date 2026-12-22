-- Golden Rooster : plus besoin d'etre membre de The Chicken Coop.
-- La verification quotidienne (rappel 8h, expulsion 10h) disparait.
select cron.unschedule(jobname) from cron.job where jobname in ('spicy-remind', 'spicy-enforce');
