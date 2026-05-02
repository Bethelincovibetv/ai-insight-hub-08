-- Subscriptions
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  plan text NOT NULL DEFAULT 'monthly',
  amount_usd numeric NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'inactive', -- inactive | active | expired | pending
  active_until timestamptz,
  activated_by uuid,
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own subscription" ON public.subscriptions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins manage subscriptions" ON public.subscriptions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER subscriptions_updated_at BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Payment account settings (admin-managed singleton row)
CREATE TABLE IF NOT EXISTS public.payment_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_name text,
  account_number text,
  account_name text,
  amount_ngn numeric NOT NULL DEFAULT 1500,
  amount_usd numeric NOT NULL DEFAULT 1,
  instructions text,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read payment settings" ON public.payment_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage payment settings" ON public.payment_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

INSERT INTO public.payment_settings (bank_name, account_number, account_name, amount_ngn, amount_usd, instructions)
VALUES ('Set bank name', '0000000000', 'Track Sales AI', 1500, 1, 'Transfer the exact amount, then submit your payment reference below.')
ON CONFLICT DO NOTHING;

-- Payment claims (user-submitted proof of transfer)
CREATE TABLE IF NOT EXISTS public.payment_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  reference text,
  amount_paid numeric,
  currency text NOT NULL DEFAULT 'NGN',
  payer_name text,
  note text,
  status text NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payment_claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own claims" ON public.payment_claims FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own claims" ON public.payment_claims FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins manage claims" ON public.payment_claims FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- Notify admins when a claim is submitted
CREATE OR REPLACE FUNCTION public.notify_admins_new_payment_claim()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admin_rec RECORD; biz text;
BEGIN
  SELECT COALESCE(business_name, full_name, 'A user') INTO biz FROM public.profiles WHERE id = NEW.user_id;
  FOR admin_rec IN SELECT user_id FROM public.user_roles WHERE role = 'admin' LOOP
    INSERT INTO public.notifications (title, body, audience, recipient_user_id, created_by)
    VALUES ('New payment claim from ' || COALESCE(biz, 'a user'),
            'Reference: ' || COALESCE(NEW.reference, 'n/a') || ' — ' || COALESCE(NEW.currency, 'NGN') || ' ' || COALESCE(NEW.amount_paid::text, '0'),
            'user', admin_rec.user_id, NEW.user_id);
  END LOOP;
  RETURN NEW;
END; $$;

CREATE TRIGGER payment_claims_notify_admins AFTER INSERT ON public.payment_claims
  FOR EACH ROW EXECUTE FUNCTION public.notify_admins_new_payment_claim();

-- Notify user when their subscription is activated
CREATE OR REPLACE FUNCTION public.notify_user_subscription_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'active' AND (OLD.status IS DISTINCT FROM 'active') THEN
    INSERT INTO public.notifications (title, body, audience, recipient_user_id, created_by)
    VALUES ('Subscription activated', 'Your subscription is active until ' || COALESCE(to_char(NEW.active_until, 'YYYY-MM-DD'), 'n/a'),
            'user', NEW.user_id, NEW.activated_by);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER subscriptions_notify_user AFTER UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.notify_user_subscription_change();