
-- 1) Seed feature toggles for every module + landing sections
INSERT INTO public.platform_settings (feature_key, enabled, label, description) VALUES
  ('dashboard', true, 'Dashboard', 'Main business dashboard'),
  ('customers', true, 'Customers', 'Customer directory and groups'),
  ('products', true, 'Products', 'Product catalog and stock'),
  ('sales', true, 'Sales', 'Record and track sales'),
  ('orders', true, 'Orders', 'Storefront orders inbox'),
  ('expenses', true, 'Expenses', 'Expense tracking'),
  ('invoices', true, 'Invoices', 'Invoice generator and PDFs'),
  ('reports', true, 'Reports', 'Analytics and exports'),
  ('insights', true, 'AI Insights', 'AI business assistant'),
  ('tax', true, 'Tax Calculator', 'Tax estimator'),
  ('team', true, 'Team', 'Staff management'),
  ('storefront', true, 'Storefront', 'Public storefront and design'),
  ('subscription', true, 'Subscription', 'Subscription page'),
  ('help', true, 'How-to Guide', 'Help and onboarding guide'),
  ('feedback', true, 'Feedback', 'User feedback form'),
  ('chat', true, 'Customer Support Chat', 'Support chat for businesses'),
  ('notifications', true, 'Notifications', 'In-app notifications'),
  ('settings', true, 'Settings', 'Account settings'),
  ('landing_how_it_works', true, 'Landing: How it works', 'Show How-it-works section on landing'),
  ('landing_features', true, 'Landing: Features', 'Show Features section on landing'),
  ('landing_social', true, 'Landing: Social follow', 'Show Follow-us section on landing')
ON CONFLICT (feature_key) DO NOTHING;

-- 2) Social links table
CREATE TABLE IF NOT EXISTS public.social_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL UNIQUE,
  url text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

ALTER TABLE public.social_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read active social links"
  ON public.social_links FOR SELECT
  TO anon, authenticated
  USING (active = true);

CREATE POLICY "Admins manage social links"
  ON public.social_links FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_social_links_updated_at
  BEFORE UPDATE ON public.social_links
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed empty rows so admin sees default platforms to fill in
INSERT INTO public.social_links (platform, url, active) VALUES
  ('facebook', '', false),
  ('instagram', '', false),
  ('linkedin', '', false),
  ('youtube', '', false),
  ('twitter', '', false),
  ('tiktok', '', false)
ON CONFLICT (platform) DO NOTHING;

-- 3) Extend business_members with staff details
ALTER TABLE public.business_members
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS salary numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS salary_currency text DEFAULT 'NGN',
  ADD COLUMN IF NOT EXISTS bank_name text,
  ADD COLUMN IF NOT EXISTS bank_account_number text,
  ADD COLUMN IF NOT EXISTS bank_account_name text,
  ADD COLUMN IF NOT EXISTS allowed_features text[] NOT NULL DEFAULT '{}';
