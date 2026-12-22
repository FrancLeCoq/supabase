-- Modeles dont le quota du jour est epuise : ignores jusqu'a « until ».
create table if not exists public.model_pause (
  model text primary key,
  until timestamptz not null
);
alter table public.model_pause enable row level security;   -- service_role only
revoke all on public.model_pause from anon, authenticated;
