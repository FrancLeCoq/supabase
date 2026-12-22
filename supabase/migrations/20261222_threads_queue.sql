-- File d'attente Threads : chaque actu part 5 a 40 min apres Telegram, au hasard.
create table if not exists public.threads_queue (
  id         bigint generated always as identity primary key,
  body       jsonb       not null,
  publish_at timestamptz not null default now() + (300 + random() * 2100) * interval '1 second'
);
alter table public.threads_queue enable row level security;
revoke all on public.threads_queue from anon, authenticated;
select cron.schedule('threads-queue', '* * * * *', $cron$
  with due as (delete from public.threads_queue where publish_at <= now() returning body)
  select public.call_fn('threads', body) from due
$cron$);
