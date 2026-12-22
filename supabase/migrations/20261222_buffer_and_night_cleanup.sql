-- X par Buffer : meme coffre et meme file d'attente que Threads et Facebook.
create or replace function public.social_account(p_name text) returns jsonb
language sql security definer set search_path = '' as $$
  select decrypted_secret::jsonb from vault.decrypted_secrets
  where p_name in ('threads', 'facebook', 'buffer') and name = p_name || '_account'
$$;
create or replace function public.save_social_account(p_name text, p_account jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_name not in ('threads', 'facebook', 'buffer') then raise exception 'compte inconnu'; end if;
  select id into v_id from vault.secrets where name = p_name || '_account';
  if v_id is null then perform vault.create_secret(p_account::text, p_name || '_account');
  else perform vault.update_secret(v_id, p_account::text); end if;
end $$;
alter table public.social_queue drop constraint social_queue_fn_check;
alter table public.social_queue add constraint social_queue_fn_check check (fn in ('threads', 'facebook', 'buffer'));

-- Grand nettoyage de 23h30, apres la derniere actu et le rapport.
select cron.unschedule('chat-memory-cleanup');
select cron.schedule('night-cleanup', '30 21,22 * * *', $cron$
DO $do$ BEGIN IF to_char(timezone('Europe/Paris', now()),'HH24:MI') = '23:30' THEN
  -- Remis a zero chaque soir
  DELETE FROM public.chat_memory;
  DELETE FROM public.chat_reply_lock;
  DELETE FROM public.publish_drafts;
  DELETE FROM public.admin_pending    WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.pending_connects WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.long_searches    WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.news_jobs        WHERE updated_at < now() - interval '3 hours';
  DELETE FROM public.model_pause      WHERE until < now();
  -- Journaux techniques
  DELETE FROM cron.job_run_details    WHERE start_time < now() - interval '2 days';
  DELETE FROM public.automation_sent  WHERE day::date < current_date - 60;
  -- Boutons de traduction et rappels de plus de 60 jours
  DELETE FROM public.news_i18n        WHERE created_at < now() - interval '60 days';
  DELETE FROM public.gr_reminder      WHERE created_at < now() - interval '60 days';
END IF; END $do$; $cron$);
