INSERT INTO public.platform_settings (feature_key, enabled, label, description)
VALUES ('wallet', true, 'Wallet', 'Let users fund their wallet and transfer money to other Track Sales AI accounts.')
ON CONFLICT (feature_key) DO NOTHING;

GRANT SELECT, INSERT ON public.wallet_accounts TO authenticated;
GRANT SELECT ON public.wallet_transactions TO authenticated;
GRANT ALL ON public.wallet_accounts TO service_role;
GRANT ALL ON public.wallet_transactions TO service_role;

CREATE OR REPLACE FUNCTION public.create_wallet_funding(p_amount numeric)
RETURNS TABLE (transaction_id uuid, reference text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  wallet public.wallet_accounts%ROWTYPE;
  funding_id uuid;
  funding_reference text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in';
  END IF;
  IF p_amount IS NULL OR p_amount < 100 THEN
    RAISE EXCEPTION 'Minimum funding amount is ₦100';
  END IF;
  IF p_amount > 100000000 THEN
    RAISE EXCEPTION 'Funding amount is too large';
  END IF;

  INSERT INTO public.wallet_accounts (user_id, currency, balance)
  VALUES (auth.uid(), 'NGN', 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO wallet
  FROM public.wallet_accounts
  WHERE user_id = auth.uid()
  FOR UPDATE;

  funding_reference := 'wallet-' || replace(gen_random_uuid()::text, '-', '');

  INSERT INTO public.wallet_transactions (
    wallet_id, user_id, type, status, amount, currency,
    provider, provider_reference, description, metadata
  ) VALUES (
    wallet.id, auth.uid(), 'funding', 'pending', p_amount, wallet.currency,
    'paystack', funding_reference, 'Wallet funding', '{}'::jsonb
  )
  RETURNING id INTO funding_id;

  transaction_id := funding_id;
  reference := funding_reference;
  RETURN NEXT;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_wallet_funding(numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_wallet_funding(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.find_wallet_recipient(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_wallet_funds_by_account(text, numeric, text) TO authenticated;