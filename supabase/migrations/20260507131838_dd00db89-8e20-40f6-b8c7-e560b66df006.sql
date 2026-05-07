
-- Profiles: industry + storefront fields
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS industry text,
  ADD COLUMN IF NOT EXISTS storefront_slug text UNIQUE,
  ADD COLUMN IF NOT EXISTS storefront_theme jsonb;

-- Products: menu fields
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS is_available boolean NOT NULL DEFAULT true;

-- Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  order_number text NOT NULL DEFAULT ('ORD-' || to_char(now(),'YYMMDDHH24MISS') || '-' || substr(gen_random_uuid()::text,1,4)),
  customer_name text NOT NULL,
  customer_phone text,
  customer_address text,
  notes text,
  status text NOT NULL DEFAULT 'new',
  total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid,
  name text NOT NULL,
  unit_price numeric NOT NULL DEFAULT 0,
  quantity integer NOT NULL DEFAULT 1,
  total numeric NOT NULL DEFAULT 0
);
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- updated_at triggers
DROP TRIGGER IF EXISTS trg_orders_updated ON public.orders;
CREATE TRIGGER trg_orders_updated BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Orders RLS: owners/team manage; admins manage; public can insert if owner is restaurant
CREATE POLICY "Team manage orders" ON public.orders FOR ALL TO authenticated
  USING (public.is_member_of(owner_id, auth.uid()))
  WITH CHECK (public.is_member_of(owner_id, auth.uid()));
CREATE POLICY "Admins manage all orders" ON public.orders FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'))
  WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Public can place orders to restaurants" ON public.orders FOR INSERT TO anon, authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = owner_id AND p.industry = 'restaurant'));

-- Order items RLS
CREATE POLICY "Team manage order_items" ON public.order_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND public.is_member_of(o.owner_id, auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND public.is_member_of(o.owner_id, auth.uid())));
CREATE POLICY "Admins manage all order_items" ON public.order_items FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'))
  WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Public can add order_items to restaurant orders" ON public.order_items FOR INSERT TO anon, authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.orders o JOIN public.profiles p ON p.id = o.owner_id
    WHERE o.id = order_id AND p.industry = 'restaurant'
  ));

-- Public read of restaurant profile (limited via column-aware view)
CREATE OR REPLACE VIEW public.restaurant_storefronts AS
SELECT id, business_name, full_name, avatar_url, bio, phone, address, currency,
       industry, storefront_slug, storefront_theme
FROM public.profiles
WHERE industry = 'restaurant' AND storefront_slug IS NOT NULL;

GRANT SELECT ON public.restaurant_storefronts TO anon, authenticated;

-- Public can read available products for restaurants
CREATE POLICY "Public read restaurant menu" ON public.products FOR SELECT TO anon, authenticated
  USING (
    is_available = true AND EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = products.user_id AND p.industry = 'restaurant'
    )
  );

-- Notify restaurant owner on new order
CREATE OR REPLACE FUNCTION public.notify_owner_new_order()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.notifications (title, body, audience, recipient_user_id, created_by)
  VALUES (
    'New order from ' || COALESCE(NEW.customer_name,'a customer'),
    'Order ' || NEW.order_number || ' • Total: ' || COALESCE(NEW.total::text,'0'),
    'user', NEW.owner_id, NEW.owner_id
  );
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_notify_owner_new_order ON public.orders;
CREATE TRIGGER trg_notify_owner_new_order AFTER INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.notify_owner_new_order();

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.order_items;
