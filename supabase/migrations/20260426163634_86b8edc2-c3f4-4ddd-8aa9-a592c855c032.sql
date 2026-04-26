
-- ============ TEAM MEMBERS ============
CREATE TYPE public.member_role AS ENUM ('manager', 'staff', 'viewer');

CREATE TABLE public.business_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL,
  member_email TEXT NOT NULL,
  member_user_id UUID,
  role public.member_role NOT NULL DEFAULT 'staff',
  active BOOLEAN NOT NULL DEFAULT true,
  invited_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  joined_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (owner_id, member_email)
);

CREATE INDEX idx_business_members_owner ON public.business_members(owner_id);
CREATE INDEX idx_business_members_user ON public.business_members(member_user_id);

ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;

-- Helper: link member_user_id when an existing user matches the email
CREATE OR REPLACE FUNCTION public.link_business_member()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.member_user_id IS NULL THEN
    SELECT id INTO NEW.member_user_id FROM auth.users WHERE lower(email) = lower(NEW.member_email) LIMIT 1;
    IF NEW.member_user_id IS NOT NULL THEN
      NEW.joined_at = now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_link_business_member
BEFORE INSERT OR UPDATE ON public.business_members
FOR EACH ROW EXECUTE FUNCTION public.link_business_member();

-- Helper: returns owner_id for a given user (their own id, or the owner that invited them)
CREATE OR REPLACE FUNCTION public.business_owner_for(_user_id UUID)
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT owner_id FROM public.business_members WHERE member_user_id = _user_id AND active LIMIT 1),
    _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_member_of(_owner UUID, _user UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _owner = _user OR EXISTS (
    SELECT 1 FROM public.business_members
    WHERE owner_id = _owner AND member_user_id = _user AND active
  );
$$;

CREATE POLICY "Owners manage members" ON public.business_members
  FOR ALL TO authenticated
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Members view own membership" ON public.business_members
  FOR SELECT TO authenticated USING (auth.uid() = member_user_id);

CREATE POLICY "Admins manage all members" ON public.business_members
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ============ EXTEND EXISTING TABLES — shared access for team members ============
DROP POLICY IF EXISTS "Owner all customers" ON public.customers;
CREATE POLICY "Team access customers" ON public.customers FOR ALL TO authenticated
  USING (public.is_member_of(user_id, auth.uid())) WITH CHECK (public.is_member_of(user_id, auth.uid()));

DROP POLICY IF EXISTS "Owner all products" ON public.products;
CREATE POLICY "Team access products" ON public.products FOR ALL TO authenticated
  USING (public.is_member_of(user_id, auth.uid())) WITH CHECK (public.is_member_of(user_id, auth.uid()));

DROP POLICY IF EXISTS "Owner all sales" ON public.sales;
CREATE POLICY "Team access sales" ON public.sales FOR ALL TO authenticated
  USING (public.is_member_of(user_id, auth.uid())) WITH CHECK (public.is_member_of(user_id, auth.uid()));

DROP POLICY IF EXISTS "Owner all expenses" ON public.expenses;
CREATE POLICY "Team access expenses" ON public.expenses FOR ALL TO authenticated
  USING (public.is_member_of(user_id, auth.uid())) WITH CHECK (public.is_member_of(user_id, auth.uid()));

-- ============ PROFILE FIELDS ============
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS job_title TEXT;

-- Reset all currencies to NGN
UPDATE public.profiles SET currency = 'NGN';
ALTER TABLE public.profiles ALTER COLUMN currency SET DEFAULT 'NGN';

-- Allow members to view owner profile (for display); admins already covered
CREATE POLICY "Team view owner profile" ON public.profiles FOR SELECT TO authenticated
  USING (public.is_member_of(id, auth.uid()));

-- ============ INVOICES ============
CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  customer_id UUID,
  invoice_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  subtotal NUMERIC NOT NULL DEFAULT 0,
  tax NUMERIC NOT NULL DEFAULT 0,
  discount NUMERIC NOT NULL DEFAULT 0,
  total NUMERIC NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_invoices_user ON public.invoices(user_id);

CREATE TABLE public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  product_id UUID,
  description TEXT NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 1,
  unit_price NUMERIC NOT NULL DEFAULT 0,
  total NUMERIC NOT NULL DEFAULT 0
);
CREATE INDEX idx_invoice_items_invoice ON public.invoice_items(invoice_id);

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team access invoices" ON public.invoices FOR ALL TO authenticated
  USING (public.is_member_of(user_id, auth.uid())) WITH CHECK (public.is_member_of(user_id, auth.uid()));
CREATE POLICY "Admins view all invoices" ON public.invoices FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Team access invoice items" ON public.invoice_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id AND public.is_member_of(i.user_id, auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id AND public.is_member_of(i.user_id, auth.uid())));
CREATE POLICY "Admins view all invoice items" ON public.invoice_items FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_invoices_updated BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ NOTIFICATIONS ============
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT,
  audience TEXT NOT NULL DEFAULT 'all', -- 'all' | 'user'
  recipient_user_id UUID,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_recipient ON public.notifications(recipient_user_id);

CREATE TABLE public.notification_reads (
  notification_id UUID NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, user_id)
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read targeted notifications" ON public.notifications FOR SELECT TO authenticated
  USING (audience = 'all' OR recipient_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage notifications" ON public.notifications FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users manage own reads" ON public.notification_reads FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ USER SETTINGS ============
CREATE TABLE public.user_settings (
  user_id UUID PRIMARY KEY,
  theme TEXT NOT NULL DEFAULT 'system',
  email_notifications BOOLEAN NOT NULL DEFAULT true,
  push_notifications BOOLEAN NOT NULL DEFAULT true,
  timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own settings" ON public.user_settings FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins view all settings" ON public.user_settings FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- ============ FEATURE FLAGS ============
INSERT INTO public.platform_settings (feature_key, label, description, enabled) VALUES
  ('invoices', 'Invoices', 'Create and manage invoices with PDF export', true),
  ('reports', 'Reports & Analytics', 'Charts, product ranking, business insights', true),
  ('team', 'Team Management', 'Invite workers and assign roles', true),
  ('notifications', 'Notifications', 'Platform notifications and alerts', true),
  ('settings', 'Account Settings', 'User account preferences', true)
ON CONFLICT (feature_key) DO NOTHING;

-- ============ PROMOTE ADMIN ============
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::app_role FROM auth.users WHERE lower(email) = 'bethelgoodgift3@gmail.com'
ON CONFLICT DO NOTHING;

-- ============ REALTIME ============
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notification_reads;
