-- SVK V98: Spielberichte (Tore, Startelf, Bank, Wechsel, Karten) je Spiel
-- Öffentlich lesbar sind nur veröffentlichte Berichte.
-- Schreiben: admin, editor, herren_news_redaktion (Herren-Teams) und damen_redaktion (nur Frauen).

CREATE TABLE IF NOT EXISTS public.match_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team text NOT NULL DEFAULT 'herren1' CHECK (team IN ('herren1','herren2','frauen')),
  match_date date NOT NULL,
  kickoff text NOT NULL DEFAULT '',
  home text NOT NULL,
  away text NOT NULL,
  score text NOT NULL DEFAULT '',
  halftime text NOT NULL DEFAULT '',
  competition text NOT NULL DEFAULT '',
  venue text NOT NULL DEFAULT '',
  referee text NOT NULL DEFAULT '',
  attendance integer,
  coach text NOT NULL DEFAULT '',
  starters jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{number,name,captain,keeper}]
  bench jsonb NOT NULL DEFAULT '[]'::jsonb,     -- [{number,name}]
  goals jsonb NOT NULL DEFAULT '[]'::jsonb,     -- [{minute,side:'svk'|'opp',scorer,assist,kind:'tor'|'elfmeter'|'eigentor'}]
  subs jsonb NOT NULL DEFAULT '[]'::jsonb,      -- [{minute,out,in}]
  cards jsonb NOT NULL DEFAULT '[]'::jsonb,     -- [{minute,player,side,kind:'gelb'|'gelbrot'|'rot'}]
  summary text NOT NULL DEFAULT '',
  published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team, match_date, home, away)
);

ALTER TABLE public.match_reports ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.svk_can_edit_match_report(t text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND (p.role IN ('admin','editor')
           OR (p.role = 'herren_news_redaktion' AND t IN ('herren1','herren2'))
           OR (p.role = 'damen_redaktion' AND t = 'frauen'))
  );
$$;
REVOKE ALL ON FUNCTION public.svk_can_edit_match_report(text) FROM public;
GRANT EXECUTE ON FUNCTION public.svk_can_edit_match_report(text) TO anon, authenticated; -- liefert für anon immer false

DROP POLICY IF EXISTS "v98 match_reports public read" ON public.match_reports;
CREATE POLICY "v98 match_reports public read" ON public.match_reports
  FOR SELECT TO anon, authenticated
  USING (published OR public.svk_can_edit_match_report(team));

DROP POLICY IF EXISTS "v98 match_reports insert" ON public.match_reports;
CREATE POLICY "v98 match_reports insert" ON public.match_reports
  FOR INSERT TO authenticated WITH CHECK (public.svk_can_edit_match_report(team));

DROP POLICY IF EXISTS "v98 match_reports update" ON public.match_reports;
CREATE POLICY "v98 match_reports update" ON public.match_reports
  FOR UPDATE TO authenticated
  USING (public.svk_can_edit_match_report(team))
  WITH CHECK (public.svk_can_edit_match_report(team));

DROP POLICY IF EXISTS "v98 match_reports delete" ON public.match_reports;
CREATE POLICY "v98 match_reports delete" ON public.match_reports
  FOR DELETE TO authenticated USING (public.svk_can_edit_match_report(team));

GRANT SELECT ON TABLE public.match_reports TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.match_reports TO authenticated;
