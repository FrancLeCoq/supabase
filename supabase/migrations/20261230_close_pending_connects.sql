-- Seul le bot (service role) lit et ecrit cette table : plus aucun acces avec la cle publique.
DROP POLICY IF EXISTS "Allow public insert" ON public.pending_connects;
REVOKE ALL ON public.pending_connects FROM anon, authenticated;
