-- Audience du site et des comptes, pour /audience. Que des totaux par jour (heure de Paris) : aucune ligne par visiteur, aucune adresse IP.
--   vues, visiteurs, page:<nom>, jeu:<nom>, joue:<nom>, langue:<fr|en>, de:<provenance>   site web (fonction site-visit)
--   abonnes:<reseau>, total:<reseau>:<posts depuis le>                                    releves de 13 h et 22h55 (daily-report) et de /audience
--   ecart:<reseau>                                                                        minutes entre ce total et minuit
create table if not exists public.audience (
  day date not null default (timezone('Europe/Paris', now()))::date,
  what text not null check (length(what) <= 40),
  n bigint not null default 0,
  primary key (day, what)
);
alter table public.audience enable row level security;
revoke all on public.audience from anon, authenticated;
grant select, insert, update, delete on public.audience to service_role;

-- Une visite : chaque compteur nomme gagne 1.
create or replace function public.audience_add(p_what text[]) returns void
language sql set search_path to '' as $function$
  insert into public.audience as a (what, n) select distinct w, 1 from unnest(p_what) w
  on conflict (day, what) do update set n = a.n + 1
$function$;
revoke all on function public.audience_add(text[]) from public, anon, authenticated;
grant execute on function public.audience_add(text[]) to service_role;
