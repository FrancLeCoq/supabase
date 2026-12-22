-- Infos trouvees par la recherche web, en attente de redaction / photo / envoi.
-- La ligne est effacee juste avant la publication. Texte et liens uniquement.
create table if not exists public.news_jobs (
  id bigint generated always as identity primary key,
  fn text not null, body jsonb not null, carry jsonb not null,
  resumes int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.news_jobs enable row level security;
revoke all on public.news_jobs from anon, authenticated;
alter table public.daily_news_log add column if not exists image_credit text;

-- Reprend une info dont l'execution a ete coupee (rien depuis 6 min, 3 fois max).
create or replace function public.resume_stale_news()
returns void language plpgsql set search_path = '' as $$
declare r record;
begin
  delete from public.news_jobs where created_at < now() - interval '3 hours';
  for r in
    update public.news_jobs set resumes = resumes + 1, updated_at = now()
    where updated_at < now() - interval '6 minutes' and resumes < 3
    returning id, fn, body, carry
  loop
    perform public.call_fn(r.fn, r.body || jsonb_build_object('carry', r.carry || jsonb_build_object('job', r.id)));
  end loop;
end $$;
revoke execute on function public.resume_stale_news() from public, anon, authenticated;
select cron.schedule('resume-stale-news', '* * * * *', 'select public.resume_stale_news()');
