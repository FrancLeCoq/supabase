-- Reglages du owner. news_chars : longueur des actus, emoji compris (« Nb de caractères » dans /postauto).
create table if not exists public.bot_setting (
  key text primary key,
  value integer not null,
  updated_at timestamptz not null default now()
);
alter table public.bot_setting enable row level security;
revoke all on public.bot_setting from anon, authenticated;
grant select, insert, update, delete on public.bot_setting to service_role;
insert into public.bot_setting (key, value) values ('news_chars', 280) on conflict (key) do nothing;

-- Titre ecrit sur la photo d'une actu : { en, fr, bare, frPhoto, enPhoto } (photo d'origine et ses deux versions).
alter table public.publish_drafts add column if not exists title jsonb;

-- Market cap TON saisi a la main : il vaut pour 1 milliard de jetons (comme sur Blum), pas pour les seuls jetons deja vendus.
update public.franc_price p set price_usd = m.market_cap_usd / 1e9
from public.franc_market m where p.chain = 'ton' and m.chain = 'ton' and p.at = m.updated_at and m.market_cap_usd > 0;
