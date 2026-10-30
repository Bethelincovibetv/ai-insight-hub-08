CREATE OR REPLACE FUNCTION public.resolve_api_key(_key_hash text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT user_id
  FROM public.api_keys
  WHERE key_hash = _key_hash
    AND revoked_at IS NULL
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.resolve_api_key(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_api_key(text) TO anon, authenticated;

CREATE POLICY "Team view owner subscription"
ON public.subscriptions
FOR SELECT
TO authenticated
USING (public.is_member_of(user_id, auth.uid()));