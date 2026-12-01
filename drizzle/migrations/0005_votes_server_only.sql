DROP POLICY IF EXISTS "Anyone can read votes" ON public.votes;
DROP POLICY IF EXISTS "Anyone can remove votes" ON public.votes;
DROP POLICY IF EXISTS "Family members can add valid votes" ON public.votes;
REVOKE ALL ON public.votes FROM anon, authenticated;
GRANT ALL ON public.votes TO service_role;