-- Compte Threads : le jeton vit dans le coffre (vault), jamais dans une table.
-- Contenu : {"token","id","username","renewed_at"}. Reserve au service role.
create or replace function public.threads_account() returns jsonb
language sql security definer set search_path = '' as $$
  select decrypted_secret::jsonb from vault.decrypted_secrets where name = 'threads_account'
$$;
create or replace function public.save_threads_account(p_account jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'threads_account';
  if v_id is null then perform vault.create_secret(p_account::text, 'threads_account');
  else perform vault.update_secret(v_id, p_account::text); end if;
end $$;
revoke all on function public.threads_account(), public.save_threads_account(jsonb) from public, anon, authenticated;
grant execute on function public.threads_account(), public.save_threads_account(jsonb) to service_role;
