-- /stop par plateforme. nets : plateformes ou la rubrique est arretee alors qu'elle continue ailleurs
-- (tg, x, threads, facebook, instagram). stopped = true : arretee partout, nets ne compte plus.
alter table public.feed_switch add column if not exists nets text[] not null default '{}';
