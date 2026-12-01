DROP POLICY IF EXISTS "Anyone can add votes" ON public.votes;
CREATE POLICY "Family members can add valid votes" ON public.votes FOR INSERT TO anon, authenticated
WITH CHECK (
  voter IN ('mom','dad','daughter','son')
  AND member IN ('mom','dad','daughter','son')
  AND voter <> member
  AND value IN (-1, 1)
  AND day BETWEEN CURRENT_DATE - 1 AND CURRENT_DATE + 1
  AND (comment IS NULL OR char_length(comment) <= 300)
);