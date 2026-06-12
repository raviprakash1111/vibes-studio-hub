ALTER TABLE public.expense_categories
  ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT 'Tag',
  ADD COLUMN IF NOT EXISTS color text NOT NULL DEFAULT 'slate';