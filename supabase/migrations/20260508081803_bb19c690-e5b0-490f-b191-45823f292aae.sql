
-- Announcements
CREATE TABLE public.storefront_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  title text NOT NULL,
  body text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.storefront_announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team manage announcements" ON public.storefront_announcements
  FOR ALL TO authenticated
  USING (is_member_of(owner_id, auth.uid()))
  WITH CHECK (is_member_of(owner_id, auth.uid()));

CREATE POLICY "Admins manage all announcements" ON public.storefront_announcements
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Public read restaurant announcements" ON public.storefront_announcements
  FOR SELECT TO anon, authenticated
  USING (active = true AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = owner_id AND p.industry = 'restaurant'
  ));

CREATE TRIGGER trg_announcements_updated_at
BEFORE UPDATE ON public.storefront_announcements
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-save customer when order placed
CREATE OR REPLACE FUNCTION public.upsert_customer_from_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE existing uuid;
BEGIN
  IF NEW.customer_phone IS NOT NULL AND length(trim(NEW.customer_phone)) > 0 THEN
    SELECT id INTO existing FROM public.customers
      WHERE user_id = NEW.owner_id AND phone = NEW.customer_phone LIMIT 1;
  END IF;
  IF existing IS NULL THEN
    SELECT id INTO existing FROM public.customers
      WHERE user_id = NEW.owner_id AND lower(name) = lower(NEW.customer_name) LIMIT 1;
  END IF;
  IF existing IS NULL THEN
    INSERT INTO public.customers (user_id, name, phone, notes, status)
    VALUES (NEW.owner_id, NEW.customer_name, NEW.customer_phone,
            COALESCE('From storefront order ' || NEW.order_number, NULL),
            'customer');
  ELSE
    UPDATE public.customers
      SET phone = COALESCE(phone, NEW.customer_phone),
          status = 'customer',
          updated_at = now()
    WHERE id = existing;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_orders_save_customer
AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.upsert_customer_from_order();

-- Existing notify_owner_new_order trigger
CREATE TRIGGER trg_orders_notify_owner
AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_owner_new_order();

-- Record sales when order completed
CREATE OR REPLACE FUNCTION public.record_sales_on_order_complete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE cust_id uuid; it record;
BEGIN
  IF NEW.status = 'completed' AND (OLD.status IS DISTINCT FROM 'completed') THEN
    SELECT id INTO cust_id FROM public.customers
      WHERE user_id = NEW.owner_id
        AND ( (NEW.customer_phone IS NOT NULL AND phone = NEW.customer_phone)
              OR lower(name) = lower(NEW.customer_name) )
      LIMIT 1;
    FOR it IN SELECT * FROM public.order_items WHERE order_id = NEW.id LOOP
      INSERT INTO public.sales (user_id, product_id, customer_id, quantity, unit_price, total, status, sold_at)
      VALUES (NEW.owner_id, it.product_id, cust_id, it.quantity, it.unit_price, it.total, 'completed', now());
    END LOOP;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_orders_record_sales
AFTER UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.record_sales_on_order_complete();
