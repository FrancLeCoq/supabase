-- Sauvegarde NAS : la copie donne aussi la liste des images du bot (bucket assets), que le NAS telecharge.
create or replace function public.backup_data() returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare t text; v jsonb; r jsonb := '{}';
begin
  foreach t in array array['wallets','pet_state','cashback_claims','chickenblast_scores','eggsponential_scores','reflex_scores',
    'franc_market','bot_pause','user_pause','business_connections','welcome_pending','setup_i18n','scheduled_posts','news_i18n','daily_news_log','automation_sent'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into v;
    r := r || jsonb_build_object(t, v);
  end loop;
  return jsonb_build_object('made_at', now(), 'tables', r,
    'cron', (select jsonb_agg(jsonb_build_object('name', jobname, 'schedule', schedule, 'command', command, 'active', active)) from cron.job),
    'images', (select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'size', (o.metadata->>'size')::bigint) order by o.name), '[]') from storage.objects o where o.bucket_id = 'assets' and o.name not like '.%'));
end $function$;
