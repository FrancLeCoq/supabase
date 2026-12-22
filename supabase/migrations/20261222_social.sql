-- Threads et Facebook : comptes (jetons dans le coffre) et file d'attente communs.
create or replace function public.social_account(p_name text) returns jsonb
language sql security definer set search_path = '' as $$
  select decrypted_secret::jsonb from vault.decrypted_secrets
  where p_name in ('threads', 'facebook') and name = p_name || '_account'
$$;
create or replace function public.save_social_account(p_name text, p_account jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_name not in ('threads', 'facebook') then raise exception 'compte inconnu'; end if;
  select id into v_id from vault.secrets where name = p_name || '_account';
  if v_id is null then perform vault.create_secret(p_account::text, p_name || '_account');
  else perform vault.update_secret(v_id, p_account::text); end if;
end $$;
revoke all on function public.social_account(text), public.save_social_account(text, jsonb) from public, anon, authenticated;
grant execute on function public.social_account(text), public.save_social_account(text, jsonb) to service_role;

-- Chaque actu part 5 a 40 min apres Telegram, au hasard et separement par reseau.
create table if not exists public.social_queue (
  id         bigint generated always as identity primary key,
  fn         text        not null check (fn in ('threads', 'facebook')),
  body       jsonb       not null,
  publish_at timestamptz not null default now() + (300 + random() * 2100) * interval '1 second'
);
alter table public.social_queue enable row level security;
revoke all on public.social_queue from anon, authenticated;
select cron.schedule('social-queue', '* * * * *', $cron$
  with due as (delete from public.social_queue where publish_at <= now() returning fn, body)
  select public.call_fn(fn, body) from due
$cron$);

-- Remplaces par les objets ci-dessus.
select cron.unschedule('threads-queue') where exists (select 1 from cron.job where jobname = 'threads-queue');
drop table if exists public.threads_queue;
drop function if exists public.threads_account();
drop function if exists public.save_threads_account(jsonb);
