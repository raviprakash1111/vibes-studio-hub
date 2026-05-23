CREATE TABLE IF NOT EXISTS public.dues_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  q text NOT NULL DEFAULT '',
  batch_filter text NOT NULL DEFAULT 'all',
  month_filter text NOT NULL DEFAULT 'all',
  sort_by text NOT NULL DEFAULT 'amount_desc',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.dues_presets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read dues_presets" ON public.dues_presets FOR SELECT USING (true);
CREATE POLICY "Public insert dues_presets" ON public.dues_presets FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update dues_presets" ON public.dues_presets FOR UPDATE USING (true);
CREATE POLICY "Public delete dues_presets" ON public.dues_presets FOR DELETE USING (true);

CREATE TRIGGER set_dues_presets_updated_at
BEFORE UPDATE ON public.dues_presets
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();