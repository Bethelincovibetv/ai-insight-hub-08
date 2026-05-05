
-- Admin full management policies across all business data
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'products','sales','customers','expenses','invoices','invoice_items',
    'customer_groups','customer_group_members','product_restock_logs','team_messages'
  ]) LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Admins manage all %1$s" ON public.%1$s', t);
    EXECUTE format($p$CREATE POLICY "Admins manage all %1$s" ON public.%1$s FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'))$p$, t);
  END LOOP;
END $$;

-- Admins can update profiles
DROP POLICY IF EXISTS "Admins update all profiles" ON public.profiles;
CREATE POLICY "Admins update all profiles" ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin'))
  WITH CHECK (public.has_role(auth.uid(),'admin'));

DROP POLICY IF EXISTS "Admins delete profiles" ON public.profiles;
CREATE POLICY "Admins delete profiles" ON public.profiles
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
