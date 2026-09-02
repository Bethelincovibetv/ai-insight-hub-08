CREATE OR REPLACE FUNCTION public.confirm_wallet_funding(p_reference text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tx public.wallet_transactions%ROWTYPE;
  credited_id uuid;
BEGIN
  SELECT wt.* INTO tx
  FROM public.wallet_transactions wt
  WHERE wt.provider_reference = p_reference
    AND wt.type = 'funding'
    AND wt.user_id = auth.uid()
  FOR UPDATE;

  IF tx.id IS NULL THEN
    RAISE EXCEPTION 'Funding transaction not found';
  END IF;

  IF tx.status = 'confirmed' THEN
    RETURN tx.id;
  END IF;

  IF tx.status <> 'pending' THEN
    RAISE EXCEPTION 'Funding transaction is not pending';
  END IF;

  UPDATE public.wallet_accounts
  SET balance = balance + tx.amount,
      updated_at = now()
  WHERE id = tx.wallet_id
  RETURNING id INTO credited_id;

  IF credited_id IS NULL THEN
    RAISE EXCEPTION 'Wallet not found';
  END IF;

  UPDATE public.wallet_transactions
  SET status = 'confirmed',
      metadata = metadata || jsonb_build_object('credited_at', now())
  WHERE id = tx.id;

  RETURN tx.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.confirm_wallet_funding(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.transfer_wallet_funds(p_recipient_user_id uuid, p_amount numeric, p_description text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sender_wallet public.wallet_accounts%ROWTYPE;
  recipient_wallet public.wallet_accounts%ROWTYPE;
  transfer_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in';
  END IF;
  IF p_recipient_user_id IS NULL OR p_recipient_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Choose another registered user';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Transfer amount must be greater than zero';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_recipient_user_id) THEN
    RAISE EXCEPTION 'Recipient account not found';
  END IF;

  SELECT * INTO sender_wallet
  FROM public.wallet_accounts
  WHERE user_id = auth.uid()
  FOR UPDATE;

  IF sender_wallet.id IS NULL THEN
    RAISE EXCEPTION 'Your wallet is not ready yet';
  END IF;
  IF sender_wallet.currency <> 'NGN' THEN
    RAISE EXCEPTION 'Only NGN transfers are currently supported';
  END IF;
  IF sender_wallet.balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient wallet balance';
  END IF;

  INSERT INTO public.wallet_accounts (user_id, currency, balance)
  VALUES (p_recipient_user_id, sender_wallet.currency, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO recipient_wallet
  FROM public.wallet_accounts
  WHERE user_id = p_recipient_user_id
  FOR UPDATE;

  UPDATE public.wallet_accounts
  SET balance = balance - p_amount, updated_at = now()
  WHERE id = sender_wallet.id;

  UPDATE public.wallet_accounts
  SET balance = balance + p_amount, updated_at = now()
  WHERE id = recipient_wallet.id;

  INSERT INTO public.wallet_transactions (
    wallet_id, user_id, recipient_user_id, type, status, amount, currency,
    provider_reference, description, metadata
  ) VALUES (
    sender_wallet.id, auth.uid(), p_recipient_user_id, 'transfer', 'confirmed', p_amount,
    sender_wallet.currency, 'transfer-' || gen_random_uuid()::text,
    COALESCE(NULLIF(trim(p_description), ''), 'Wallet transfer'),
    jsonb_build_object('recipient_user_id', p_recipient_user_id)
  ) RETURNING id INTO transfer_id;

  RETURN transfer_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.transfer_wallet_funds(uuid, numeric, text) TO authenticated;