CREATE POLICY "Owners can view their staff visits"
ON public.site_visits
FOR SELECT
TO authenticated
USING (
  user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.business_members bm
    WHERE bm.owner_id = auth.uid()
      AND bm.member_user_id = site_visits.user_id
  )
);