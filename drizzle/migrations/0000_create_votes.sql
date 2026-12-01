CREATE TABLE public.votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member text NOT NULL CHECK (member IN ('mom','dad','daughter','son')),
  day date NOT NULL DEFAULT current_date,
  value smallint NOT NULL CHECK (value IN (1,-1)),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.votes TO anon, authenticated;
GRANT ALL ON public.votes TO service_role;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read votes" ON public.votes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can add votes" ON public.votes FOR INSERT TO anon, authenticated WITH CHECK (true);