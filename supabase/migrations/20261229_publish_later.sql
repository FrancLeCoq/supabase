-- « Publier plus tard » sur les actus aussi (remplace /postprog). news : { title, slot, text } d'une actu, vide pour un /post.
-- Les posts programmes ne sont jamais nettoyes.
alter table public.scheduled_posts add column if not exists news jsonb;
