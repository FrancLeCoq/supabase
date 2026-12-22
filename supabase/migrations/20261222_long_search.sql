-- Gemma peut mettre plusieurs minutes a repondre, plus que la duree de vie
-- d'une edge function. La base attend donc a sa place (5 min au plus) :
-- start_long_search cree la demande et un cron a usage unique qui l'execute.
create extension if not exists http with schema extensions;

create table if not exists public.long_searches (
  id bigint generated always as identity primary key,
  model text not null,
  request jsonb,              -- effaces des la fin
  api_key text,
  status int,                 -- null = en cours, 0 = pas de reponse, sinon code HTTP
  response text,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
alter table public.long_searches enable row level security;   -- service_role only
revoke all on public.long_searches from anon, authenticated;

create or replace function public.run_long_search(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare j record; r record;
begin
  perform cron.unschedule('long-search-' || p_id);
  select * into j from public.long_searches where id = p_id and done_at is null;
  if not found then return; end if;
  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '300000');
    select h.status, h.content into r from extensions.http((
      'POST', 'https://generativelanguage.googleapis.com/v1beta/models/' || j.model || ':generateContent',
      array[extensions.http_header('x-goog-api-key', j.api_key)], 'application/json', j.request::text
    )::extensions.http_request) h;
    update public.long_searches set status = r.status, response = r.content, request = null, api_key = null, done_at = clock_timestamp() where id = p_id;
  exception when others then
    update public.long_searches set status = 0, response = left(sqlerrm, 200), request = null, api_key = null, done_at = clock_timestamp() where id = p_id;
  end;
end $$;

create or replace function public.start_long_search(p_model text, p_request jsonb, p_key text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if p_model !~ '^[a-z0-9.-]+$' then raise exception 'modele invalide'; end if;
  delete from public.long_searches where created_at < now() - interval '6 hours';
  insert into public.long_searches (model, request, api_key) values (p_model, p_request, p_key) returning id into v_id;
  perform cron.schedule('long-search-' || v_id, '2 seconds',
    format('set statement_timeout = 320000; select public.run_long_search(%s)', v_id));
  return v_id;
end $$;
revoke execute on function public.run_long_search(bigint) from public, anon, authenticated;
revoke execute on function public.start_long_search(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.start_long_search(text, jsonb, text) to service_role;

-- Plus de credit photo : seules des images sans mention obligatoire sont prises.
alter table public.daily_news_log drop column if exists image_credit;
