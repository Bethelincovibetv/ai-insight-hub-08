-- 1. Budgets
CREATE TABLE public.budgets (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  month text NOT NULL,
  category text NOT NULL,
  limit_amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, month, category)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.budgets TO authenticated;
GRANT ALL ON public.budgets TO service_role;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own or business budgets" ON public.budgets FOR ALL TO authenticated
USING (user_id = auth.uid() OR public.is_member_of(user_id, auth.uid()))
WITH CHECK (user_id = auth.uid() OR public.is_member_of(user_id, auth.uid()));
CREATE TRIGGER budgets_updated_at BEFORE UPDATE ON public.budgets
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Savings goals
CREATE TABLE public.savings_goals (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  name text NOT NULL,
  target_amount numeric NOT NULL DEFAULT 0,
  saved_amount numeric NOT NULL DEFAULT 0,
  target_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.savings_goals TO authenticated;
GRANT ALL ON public.savings_goals TO service_role;
ALTER TABLE public.savings_goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own or business savings goals" ON public.savings_goals FOR ALL TO authenticated
USING (user_id = auth.uid() OR public.is_member_of(user_id, auth.uid()))
WITH CHECK (user_id = auth.uid() OR public.is_member_of(user_id, auth.uid()));
CREATE TRIGGER savings_goals_updated_at BEFORE UPDATE ON public.savings_goals
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Bill reminders
CREATE TABLE public.bill_reminders (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  name text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  category text,
  due_date date NOT NULL,
  repeat_interval text NOT NULL DEFAULT 'monthly',
  active boolean NOT NULL DEFAULT true,
  last_paid_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bill_reminders TO authenticated;
GRANT ALL ON public.bill_reminders TO service_role;
ALTER TABLE public.bill_reminders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own or business bills" ON public.bill_reminders FOR ALL TO authenticated
USING (user_id = auth.uid() OR public.is_member_of(user_id, auth.uid()))
WITH CHECK (user_id = auth.uid() OR public.is_member_of(user_id, auth.uid()));
CREATE TRIGGER bill_reminders_updated_at BEFORE UPDATE ON public.bill_reminders
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. Recurring expenses
CREATE TABLE public.recurring_expenses (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  title text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  category text,
  repeat_interval text NOT NULL DEFAULT 'monthly',
  next_due_at date NOT NULL,
  active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recurring_expenses TO authenticated;
GRANT ALL ON public.recurring_expenses TO service_role;
ALTER TABLE public.recurring_expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own or business recurring expenses" ON public.recurring_expenses FOR ALL TO authenticated
USING (user_id = auth.uid() OR public.is_member_of(user_id, auth.uid()))
WITH CHECK (user_id = auth.uid() OR public.is_member_of(user_id, auth.uid()));
CREATE TRIGGER recurring_expenses_updated_at BEFORE UPDATE ON public.recurring_expenses
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 5. Suppliers
CREATE TABLE public.suppliers (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  name text NOT NULL,
  company text,
  phone text,
  email text,
  address text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.suppliers TO authenticated;
GRANT ALL ON public.suppliers TO service_role;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own or business suppliers" ON public.suppliers FOR ALL TO authenticated
USING (user_id = auth.uid() OR public.is_member_of(user_id, auth.uid()))
WITH CHECK (user_id = auth.uid() OR public.is_member_of(user_id, auth.uid()));
CREATE TRIGGER suppliers_updated_at BEFORE UPDATE ON public.suppliers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6. Payment claim proof
ALTER TABLE public.payment_claims ADD COLUMN IF NOT EXISTS proof_url text;

-- 7. Feature switches
INSERT INTO public.platform_settings (feature_key, label, description, enabled) VALUES
  ('budget', 'Budget Planner', 'Monthly budget limits and spending tracker', true),
  ('savings', 'Savings Goals', 'Savings goal tracking', true),
  ('bills', 'Bill Reminders', 'Bill and utility due-date reminders', true),
  ('recurring', 'Recurring Expenses', 'Manage repeating expenses', true),
  ('suppliers', 'Suppliers', 'Supplier directory for businesses', true)
ON CONFLICT (feature_key) DO NOTHING;