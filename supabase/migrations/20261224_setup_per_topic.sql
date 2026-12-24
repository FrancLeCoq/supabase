-- Textes des /setup : un seul par sujet. Le nettoyage de nuit n'y touche jamais ; un nouveau
-- /setup dans le meme sujet remplace l'ancien (bot-handler, saveSetup).
alter table public.setup_i18n add column if not exists thread_id bigint;
update public.setup_i18n set thread_id = case
  when en_text like '%Welcome to The Chicken Coop%' then 1
  when en_text like '%UNLOCK THE FULL EXPERIENCE%' then 405
  when en_text like '%Games Universe%' then 1300
  when en_text like '%<b>Hot Wings</b>%' then 1488
  when en_text like '%<b>World Roost</b>%' then 1489
  when en_text like '%<b>Crypto Coop</b>%' then 1490
  when en_text like '%<b>Trump News%' then 2115
  when en_text like '%<b>French Coop</b>%' then 2290 end
where thread_id is null;
delete from public.setup_i18n o using public.setup_i18n n
where n.chat_id = o.chat_id and n.thread_id = o.thread_id and n.message_id > o.message_id;
