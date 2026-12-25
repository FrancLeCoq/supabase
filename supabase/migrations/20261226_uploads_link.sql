-- Adresse de lecture commune a tous les reseaux : la meme adresse est servie par le cache de Supabase
-- des le deuxieme telechargement (quota gratuit a part). Vide tant que le fichier n'est pas publie.
alter table public.uploads add column if not exists link text not null default '';
