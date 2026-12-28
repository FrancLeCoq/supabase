-- Cours du $FRANC, releve chaque heure par la fonction franc-cours, pour les graphiques du site.
create table if not exists public.franc_price (
  chain text not null check (chain in ('solana', 'ton')),
  at timestamptz not null,
  price_usd double precision not null check (price_usd > 0),
  primary key (chain, at)
);
alter table public.franc_price enable row level security;
revoke all on public.franc_price from anon, authenticated;
grant select, insert, update, delete on public.franc_price to service_role;

-- { "solana": [[secondes, prix], ...], "ton": [...] } : un point par heure sur 31 jours, un par jour avant.
create or replace function public.franc_price_series() returns jsonb
language sql stable set search_path to '' as $function$
  select coalesce(jsonb_object_agg(s.chain, s.points), '{}'::jsonb) from (
    select p.chain, jsonb_agg(jsonb_build_array(extract(epoch from p.at)::bigint, p.price_usd) order by p.at) points from (
      select distinct on (f.chain, date_trunc(case when f.at > now() - interval '31 days' then 'hour' else 'day' end, f.at)) f.chain, f.at, f.price_usd
      from public.franc_price f
      order by f.chain, date_trunc(case when f.at > now() - interval '31 days' then 'hour' else 'day' end, f.at), f.at desc
    ) p group by p.chain) s
$function$;
revoke all on function public.franc_price_series() from public, anon, authenticated;
grant execute on function public.franc_price_series() to service_role;

select cron.schedule('franc-cours', '7 * * * *', $$select public.call_fn('franc-cours', '{"collect":true}'::jsonb)$$);
