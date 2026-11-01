DROP POLICY IF EXISTS "Team view owner subscription" ON public.subscriptions;

CREATE OR REPLACE FUNCTION public.get_business_subscription(_owner_id uuid)
RETURNS TABLE(plan text, status text, active_until timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.plan, s.status, s.active_until
  FROM public.subscriptions AS s
  WHERE s.user_id = _owner_id
    AND public.is_member_of(_owner_id, auth.uid())
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.get_business_subscription(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_business_subscription(uuid) TO authenticated;