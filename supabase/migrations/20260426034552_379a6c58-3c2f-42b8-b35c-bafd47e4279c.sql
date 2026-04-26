
-- 1. Promote target user to admin
INSERT INTO public.user_roles (user_id, role)
VALUES ('70f9df90-8600-4266-b342-f372aa6750c7', 'admin')
ON CONFLICT (user_id, role) DO NOTHING;

-- 2. Allow admins to view all profiles, roles, customers, products, sales, expenses
CREATE POLICY "Admins view all profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins view all roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage all roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins view all customers" ON public.customers
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins view all products" ON public.products
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins view all sales" ON public.sales
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins view all expenses" ON public.expenses
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 3. Currency preference on profiles (default NGN — Naira)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'NGN';

-- 4. Platform feature flags table (admin-controlled)
CREATE TABLE IF NOT EXISTS public.platform_settings (
  feature_key TEXT PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT true,
  label TEXT NOT NULL,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID
);

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- Anyone signed in can read flags (clients need to know what's enabled)
CREATE POLICY "Authenticated read platform settings" ON public.platform_settings
  FOR SELECT TO authenticated USING (true);

-- Only admins can change them
CREATE POLICY "Admins manage platform settings" ON public.platform_settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_platform_settings_updated
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 5. Seed default features (all on)
INSERT INTO public.platform_settings (feature_key, label, description, enabled) VALUES
  ('customers',  'Customers',     'CRM module for managing customers',           true),
  ('products',   'Products',      'Inventory and product catalog',               true),
  ('sales',      'Sales',         'Sales recording and tracking',                true),
  ('expenses',   'Expenses',      'Expense tracking module',                     true),
  ('insights',   'AI Insights',   'AI-powered business insights and analysis',   true),
  ('export',     'Data Export',   'Allow users to export their data',            true),
  ('signups',    'New Signups',   'Allow new users to register',                 true)
ON CONFLICT (feature_key) DO NOTHING;
