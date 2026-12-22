-- Appels programmes des fonctions, avec reprise automatique.
-- Il arrive que Supabase n'arrive pas a joindre une fonction (502/503 « upstream
-- connect error ») : elle ne demarre pas et le creneau saute. call_fn garde une
-- trace de chaque appel, retry_failed_fn_calls rejoue ces echecs-la uniquement
-- (jamais un delai depasse : la fonction a pu travailler, risque de doublon).
create table if not exists public.fn_calls (
  id bigint primary key,            -- id de la requete pg_net
  fn text not null,
  body jsonb not null,
  tries int not null default 1,
  created_at timestamptz not null default now()
);
alter table public.fn_calls enable row level security;
revoke all on public.fn_calls from anon, authenticated;

create or replace function public.call_fn(p_fn text, p_body jsonb, p_tries int default 1)
returns bigint language plpgsql set search_path = '' as $$
declare v_id bigint;
begin
  v_id := net.http_post(
    url := 'https://mubqtnqulpyehkgubhnh.supabase.co/functions/v1/' || p_fn,
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := p_body, timeout_milliseconds := 55000);
  insert into public.fn_calls (id, fn, body, tries) values (v_id, p_fn, p_body, p_tries);
  return v_id;
end $$;

create or replace function public.retry_failed_fn_calls()
returns void language plpgsql set search_path = '' as $$
declare r record;
begin
  for r in
    delete from public.fn_calls c using net._http_response h
    where h.id = c.id and h.status_code in (502, 503)
      and c.created_at > now() - interval '30 minutes'
    returning c.fn, c.body, c.tries
  loop
    if r.tries < 8 then perform public.call_fn(r.fn, r.body, r.tries + 1); end if;
  end loop;
  delete from public.fn_calls where created_at < now() - interval '2 days';
end $$;
revoke execute on function public.call_fn(text, jsonb, int) from public, anon, authenticated;
revoke execute on function public.retry_failed_fn_calls() from public, anon, authenticated;

-- Tous les creneaux a heure fixe passent par call_fn.
select cron.alter_job(jobid, command := regexp_replace(command,
  'net\.http_post\(url := ''[^'']*/functions/v1/([a-z-]+)'', headers := .*?, body := (''[^'']*''::jsonb), timeout_milliseconds := \d+\)',
  'public.call_fn(''\1'', \2)', 'g'))
from cron.job where active and command like '%x-cron-secret%' and command like '%Europe/Paris%';

select cron.schedule('retry-failed-calls', '* * * * *', 'select public.retry_failed_fn_calls()');
