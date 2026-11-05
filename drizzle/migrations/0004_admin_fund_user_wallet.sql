CREATE OR REPLACE FUNCTION public.admin_fund_user_wallet(p_user_id uuid, p_amount numeric, p_description text)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w public.wallet_accounts%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can fund wallets';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000000 THEN
    RAISE EXCEPTION 'Enter a valid amount';
  END IF;

  INSERT INTO public.wallet_accounts (user_id, currency, balance, account_number)
  VALUES (p_user_id, 'NGN', 0, '')
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO w FROM public.wallet_accounts WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wallet not found'; END IF;

  UPDATE public.wallet_accounts SET balance = balance + p_amount, updated_at = now() WHERE id = w.id;

  INSERT INTO public.wallet_transactions (wallet_id, user_id, type, status, amount, currency, provider, provider_reference, description, metadata)
  VALUES (w.id, p_user_id, 'funding', 'confirmed', p_amount, w.currency, 'admin',
    'admin-' || replace(gen_random_uuid()::text, '-', ''),
    COALESCE(NULLIF(trim(p_description), ''), 'Wallet funded by admin'),
    jsonb_build_object('admin_id', auth.uid()));

  INSERT INTO public.notifications (title, body, audience, recipient_user_id, created_by)
  VALUES ('Wallet credited', 'Your wallet was credited with ₦' || to_char(p_amount, 'FM999,999,999,990.00') || '.', 'user', p_user_id, auth.uid());

  RETURN w.balance + p_amount;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_fund_user_wallet(uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_fund_user_wallet(uuid, numeric, text) TO authenticated;

DROP POLICY IF EXISTS "Admins view all wallets" ON public.wallet_accounts;
CREATE POLICY "Admins view all wallets" ON public.wallet_accounts FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));