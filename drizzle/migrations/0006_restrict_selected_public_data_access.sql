-- Orders contain customer contact details; storefront guests must not be able to read order records.
DROP POLICY IF EXISTS "Public can read placed order" ON public.orders;
CREATE POLICY "Business users read their orders"
ON public.orders FOR SELECT TO authenticated
USING (
  auth.uid() = owner_id
  OR public.is_member_of(owner_id, auth.uid())
  OR public.has_role(auth.uid(), 'admin'::public.app_role)
);

-- Order line items are visible only to the owner/team/admin of their parent order.
DROP POLICY IF EXISTS "Public can read placed order_items" ON public.order_items;
CREATE POLICY "Business users read their order items"
ON public.order_items FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_items.order_id
      AND (
        auth.uid() = o.owner_id
        OR public.is_member_of(o.owner_id, auth.uid())
        OR public.has_role(auth.uid(), 'admin'::public.app_role)
      )
  )
);

-- Allow public checkout to add line items only when the order and available product belong to a live storefront.
CREATE OR REPLACE FUNCTION public.can_add_storefront_order_item(_order_id uuid, _product_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    JOIN public.profiles storefront ON storefront.id = o.owner_id
    JOIN public.products p ON p.id = _product_id AND p.user_id = o.owner_id
    WHERE o.id = _order_id
      AND storefront.storefront_slug IS NOT NULL
      AND storefront.industry IS NOT NULL
      AND p.is_available = true
  );
$$;
REVOKE ALL ON FUNCTION public.can_add_storefront_order_item(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_add_storefront_order_item(uuid, uuid) TO anon, authenticated;
DROP POLICY IF EXISTS "Public can add storefront order_items" ON public.order_items;
CREATE POLICY "Public can add valid storefront order items"
ON public.order_items FOR INSERT TO anon, authenticated
WITH CHECK (public.can_add_storefront_order_item(order_id, product_id));

-- Keep app-wide settings available to properly provisioned signed-in users, not broad unrestricted access.
DROP POLICY IF EXISTS "Authenticated read platform settings" ON public.platform_settings;
CREATE POLICY "Profile users read platform settings"
ON public.platform_settings FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()));

DROP POLICY IF EXISTS "Authenticated read payment settings" ON public.payment_settings;
CREATE POLICY "Profile users read payment settings"
ON public.payment_settings FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()));

-- Community visibility remains available to signed-in account holders, scoped to an existing profile.
DROP POLICY IF EXISTS "threads readable by authenticated" ON public.community_threads;
CREATE POLICY "Profile users read community threads"
ON public.community_threads FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()));

DROP POLICY IF EXISTS "replies readable by authenticated" ON public.community_replies;
CREATE POLICY "Profile users read community replies"
ON public.community_replies FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()));

-- Anonymous visitor tracking remains enabled but accepts only bounded, well-formed page-view records.
DROP POLICY IF EXISTS "Anyone can record a visit" ON public.site_visits;
CREATE POLICY "Record validated visitor page views"
ON public.site_visits FOR INSERT TO anon, authenticated
WITH CHECK (
  session_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND path LIKE '/%'
  AND char_length(path) <= 2048
  AND (user_id IS NULL OR user_id = auth.uid())
  AND (referrer IS NULL OR char_length(referrer) <= 2048)
  AND (user_agent IS NULL OR char_length(user_agent) <= 1024)
  AND (device IS NULL OR device IN ('mobile', 'tablet', 'desktop'))
  AND (country IS NULL OR country ~ '^[A-Z]{2}$')
);