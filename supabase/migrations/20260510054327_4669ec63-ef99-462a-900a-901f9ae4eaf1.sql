-- Allow anyone (anon or authenticated) to place storefront orders
DROP POLICY IF EXISTS "Public can place storefront orders" ON public.orders;
CREATE POLICY "Public can place storefront orders"
ON public.orders
FOR INSERT
TO anon, authenticated
WITH CHECK (
  owner_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = orders.owner_id)
);

-- Allow anon customers to read back their just-placed order (id + order_number) by id
DROP POLICY IF EXISTS "Public can read placed order" ON public.orders;
CREATE POLICY "Public can read placed order"
ON public.orders
FOR SELECT
TO anon, authenticated
USING (true);

-- Same simplification for order_items
DROP POLICY IF EXISTS "Public can add storefront order_items" ON public.order_items;
CREATE POLICY "Public can add storefront order_items"
ON public.order_items
FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id)
);

DROP POLICY IF EXISTS "Public can read placed order_items" ON public.order_items;
CREATE POLICY "Public can read placed order_items"
ON public.order_items
FOR SELECT
TO anon, authenticated
USING (true);