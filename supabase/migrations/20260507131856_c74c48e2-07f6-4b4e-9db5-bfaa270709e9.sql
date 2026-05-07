
DROP VIEW IF EXISTS public.restaurant_storefronts;

CREATE POLICY "Public read restaurant profiles" ON public.profiles FOR SELECT TO anon, authenticated
  USING (industry = 'restaurant' AND storefront_slug IS NOT NULL);
