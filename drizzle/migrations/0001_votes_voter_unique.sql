ALTER TABLE public.votes ADD COLUMN voter text CHECK (voter IN ('mom','dad','daughter','son'));
CREATE UNIQUE INDEX votes_one_per_voter ON public.votes (voter, member, day) WHERE voter IS NOT NULL;
GRANT DELETE ON public.votes TO anon, authenticated;
CREATE POLICY "Anyone can remove votes" ON public.votes FOR DELETE TO anon, authenticated USING (voter IS NOT NULL);