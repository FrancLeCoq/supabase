-- Bilan d'un post du owner : une ligne par publication, chaque reseau y note son
-- resultat, un seul message part 5 minutes plus tard (fonction post-prog).
create table if not exists public.post_reports (
  id         bigint generated always as identity primary key,
  title      text        not null,
  excerpt    text        not null default '',
  telegram   jsonb,                               -- { name, link }, null si pas de Telegram
  nets       text[]      not null default '{}',   -- reseaux demandes, dans l'ordre
  results    jsonb       not null default '{}',   -- { "X": { link?, error? }, ... }
  created_at timestamptz not null default now()
);
alter table public.post_reports enable row level security;
revoke all on public.post_reports from anon, authenticated;

create or replace function public.post_result(p_id bigint, p_name text, p_result jsonb)
returns void language sql set search_path = '' as $$
  update public.post_reports set results = results || jsonb_build_object(p_name, p_result) where id = p_id;
$$;
revoke execute on function public.post_result(bigint, text, jsonb) from public, anon, authenticated;
grant execute on function public.post_result(bigint, text, jsonb) to service_role;

-- Un appel perdu est refait par retry-failed-calls.
select cron.schedule('post-reports', '* * * * *', $cron$
  with due as (delete from public.post_reports where created_at <= now() - interval '5 minutes' returning *)
  select public.call_fn('post-prog', jsonb_build_object('report', to_jsonb(due))) from due
$cron$);
