-- /stop et /stophot : rubriques arretees par le owner. label : nom des sujets du Golden Rooster, donne par le NAS.
create table if not exists public.feed_switch (
  key text primary key check (char_length(key) between 1 and 60),
  label text check (char_length(label) <= 120),
  stopped boolean not null default false,
  updated_at timestamptz not null default now()
);
-- /focus : sujet mis en avant dans une rubrique, jusqu'a until (vide : le owner n'a pas encore choisi la duree).
create table if not exists public.news_focus (
  id bigint generated always as identity primary key,
  area text not null check (area in ('world', 'fr', 'crypto', 'f1', 'motogp')),
  subject text not null check (char_length(subject) between 3 and 200),
  until timestamptz,
  created_at timestamptz not null default now()
);
-- Reserve aux fonctions (service_role) : aucun acces public.
alter table public.feed_switch enable row level security;
alter table public.news_focus enable row level security;
revoke all on public.feed_switch, public.news_focus from anon, authenticated;
grant select, insert, update, delete on public.feed_switch, public.news_focus to service_role;
