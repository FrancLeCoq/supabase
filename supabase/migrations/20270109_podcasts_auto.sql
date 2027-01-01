-- Podcasts : envoi dans les sujets Telegram choisis par le owner (/podcast, Auto). Reglages : bot_setting, cles pod_points, pod_avg, pod_max, pod_nets, pod_duo.
-- sent : null, pas encore envoye ; sinon les messages envoyes, [{ chat, ids }], vide si rien n'est parti. Les episodes d'avant ne partent pas.
alter table public.podcasts add column if not exists sent jsonb;
update public.podcasts set sent = '[]' where sent is null and status = 'ready';

-- Comme avant, et en plus : un episode pret, a l'heure, pas encore envoye.
select cron.schedule('podcast-steps', '* * * * *', $$
  select public.call_fn('podcast', jsonb_build_object('id', id)) from public.podcasts
  where (status in ('facts', 'write', 'translate', 'photo', 'voice_fr', 'voice_en') and (claimed_at is null or claimed_at < now() - interval '3 minutes'))
     or (status = 'ready' and sent is null and publish_at <= now() and publish_at > now() - interval '3 hours')
$$);
