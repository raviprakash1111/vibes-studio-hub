
CREATE TABLE public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.expense_categories TO anon, authenticated;
GRANT ALL ON public.expense_categories TO service_role;

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read expense_categories" ON public.expense_categories FOR SELECT USING (true);
CREATE POLICY "Public insert expense_categories" ON public.expense_categories FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update expense_categories" ON public.expense_categories FOR UPDATE USING (true);
CREATE POLICY "Public delete expense_categories" ON public.expense_categories FOR DELETE USING (true);

CREATE TRIGGER set_expense_categories_updated_at
  BEFORE UPDATE ON public.expense_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.expense_categories (name) VALUES
  ('Rent'), ('Salary'), ('Utilities'), ('Equipment'),
  ('Marketing'), ('Maintenance'), ('General')
ON CONFLICT (name) DO NOTHING;
