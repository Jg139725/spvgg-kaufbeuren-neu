-- SVK V99: Spielberichte für alle Mannschaften (2. Herren, Frauen, Jugend)
-- team-Schlüssel wie in data/jugend-bfv.json (herren1 = 1. Herren, herren2, frauen, u19 … u08, g-jugend, maedels)
ALTER TABLE public.match_reports DROP CONSTRAINT IF EXISTS match_reports_team_check;
ALTER TABLE public.match_reports ADD CONSTRAINT match_reports_team_check
  CHECK (team IN ('herren1','herren2','frauen','u19','u17','u15','u13','u12','u11','u10','u09','u08','g-jugend','maedels'));

CREATE OR REPLACE FUNCTION public.svk_can_edit_match_report(t text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND (p.role IN ('admin','editor')
           OR (p.role = 'herren_news_redaktion' AND t IN ('herren1','herren2'))
           OR (p.role = 'damen_redaktion' AND t = 'frauen')
           OR (p.role = 'jugend_redaktion' AND t IN ('u19','u17','u15','u13','u12','u11','u10','u09','u08','g-jugend','maedels')))
  );
$$;
