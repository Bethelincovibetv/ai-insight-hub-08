
-- Profiles: public read for any industry with a storefront slug
DROP POLICY IF EXISTS "Public read restaurant profiles" ON public.profiles;
CREATE POLICY "Public read storefront profiles" ON public.profiles
FOR SELECT TO anon, authenticated
USING (storefront_slug IS NOT NULL AND industry IS NOT NULL);

-- Products: public read for available products of any storefront business
DROP POLICY IF EXISTS "Public read restaurant menu" ON public.products;
CREATE POLICY "Public read storefront products" ON public.products
FOR SELECT TO anon, authenticated
USING (
  is_available = true AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = products.user_id
      AND p.storefront_slug IS NOT NULL
      AND p.industry IS NOT NULL
  )
);

-- Announcements: public read for any storefront business
DROP POLICY IF EXISTS "Public read restaurant announcements" ON public.storefront_announcements;
CREATE POLICY "Public read storefront announcements" ON public.storefront_announcements
FOR SELECT TO anon, authenticated
USING (
  active = true AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = storefront_announcements.owner_id
      AND p.storefront_slug IS NOT NULL
      AND p.industry IS NOT NULL
  )
);

-- Orders: public can place orders for any storefront business
DROP POLICY IF EXISTS "Public can place orders to restaurants" ON public.orders;
CREATE POLICY "Public can place storefront orders" ON public.orders
FOR INSERT TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = orders.owner_id
      AND p.storefront_slug IS NOT NULL
      AND p.industry IS NOT NULL
  )
);

-- Order items: public can add items to those orders
DROP POLICY IF EXISTS "Public can add order_items to restaurant orders" ON public.order_items;
CREATE POLICY "Public can add storefront order_items" ON public.order_items
FOR INSERT TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.orders o
    JOIN public.profiles p ON p.id = o.owner_id
    WHERE o.id = order_items.order_id
      AND p.storefront_slug IS NOT NULL
      AND p.industry IS NOT NULL
  )
);
