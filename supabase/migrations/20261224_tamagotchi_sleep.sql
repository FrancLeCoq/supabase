-- Tamagotchi : le sommeil de Francis est connu du serveur, pour que ses alertes
-- suivent les memes jauges que le jeu (endormi, il recupere au lieu de s'epuiser).
alter table public.pet_state add column if not exists is_sleeping boolean not null default false;
-- Table ecrite uniquement par save-pet-state et notify-pets.
revoke all on public.pet_state from anon, authenticated;
-- notify-pets se protege elle-meme (x-cron-secret), comme les autres fonctions.
select cron.schedule('notify-francis-pets', '0 */2 * * *', $cron$ select public.call_fn('notify-pets', '{}'::jsonb) $cron$);
