-- 1. Fonctions internes : plus appelables depuis Internet.
revoke execute on function public.automation_report_today() from public, anon, authenticated;
revoke execute on function public.claim_reply_slot(text, integer) from public, anon, authenticated;
grant execute on function public.automation_report_today(), public.claim_reply_slot(text, integer) to service_role;

-- 2. Sauvegarde hebdomadaire, telechargee par le NAS (fonction backup). Aucun
-- jeton : le coffre n'y est pas. Pour remettre une table :
--   insert into public.wallets select * from jsonb_populate_recordset(null::public.wallets, '<tables.wallets>');
create or replace function public.backup_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t text; v jsonb; r jsonb := '{}';
begin
  foreach t in array array['wallets','pet_state','cashback_claims','chickenblast_scores','eggsponential_scores','reflex_scores',
    'franc_market','bot_pause','user_pause','business_connections','welcome_pending','setup_i18n','scheduled_posts','news_i18n','daily_news_log','automation_sent'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into v;
    r := r || jsonb_build_object(t, v);
  end loop;
  return jsonb_build_object('made_at', now(), 'tables', r,
    'cron', (select jsonb_agg(jsonb_build_object('name', jobname, 'schedule', schedule, 'command', command, 'active', active)) from cron.job));
end $$;
revoke execute on function public.backup_data() from public, anon, authenticated;
grant execute on function public.backup_data() to service_role;

-- 3. Alerte : toutes les 10 minutes, de 7h30 a 23h30 (Paris).
select cron.schedule('watch', '*/10 5-22 * * *', $cron$ select public.call_fn('daily-report', '{"watch":true}'::jsonb) $cron$);

-- 4. Instagram en direct : son jeton va au coffre comme les autres.
create or replace function public.social_account(p_name text) returns jsonb
language sql security definer set search_path = '' as $$
  select decrypted_secret::jsonb from vault.decrypted_secrets
  where p_name in ('threads', 'facebook', 'buffer', 'instagram') and name = p_name || '_account'
$$;
create or replace function public.save_social_account(p_name text, p_account jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_name not in ('threads', 'facebook', 'buffer', 'instagram') then raise exception 'compte inconnu'; end if;
  select id into v_id from vault.secrets where name = p_name || '_account';
  if v_id is null then perform vault.create_secret(p_account::text, p_name || '_account');
  else perform vault.update_secret(v_id, p_account::text); end if;
end $$;
revoke all on function public.social_account(text), public.save_social_account(text, jsonb) from public, anon, authenticated;
grant execute on function public.social_account(text), public.save_social_account(text, jsonb) to service_role;
