CREATE OR REPLACE FUNCTION public.generate_wallet_account_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  candidate text;
BEGIN
  LOOP
    candidate := lpad((floor(random() * 10000000000))::bigint::text, 10, '0');
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.wallet_accounts WHERE account_number = candidate
    );
  END LOOP;
  RETURN candidate;
END;
$$;

ALTER TABLE public.wallet_accounts
  ADD COLUMN account_number text;

UPDATE public.wallet_accounts
SET account_number = public.generate_wallet_account_number()
WHERE account_number IS NULL;

ALTER TABLE public.wallet_accounts
  ALTER COLUMN account_number SET DEFAULT public.generate_wallet_account_number(),
  ALTER COLUMN account_number SET NOT NULL;

CREATE UNIQUE INDEX wallet_accounts_account_number_idx
  ON public.wallet_accounts(account_number);

CREATE OR REPLACE FUNCTION public.find_wallet_recipient(p_account_number text)
RETURNS TABLE(user_id uuid, account_number text, display_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT wa.user_id,
         wa.account_number,
         COALESCE(NULLIF(trim(p.business_name), ''), NULLIF(trim(p.full_name), ''), 'TrackSalesAI user') AS display_name
  FROM public.wallet_accounts wa
  LEFT JOIN public.profiles p ON p.id = wa.user_id
  WHERE wa.account_number = trim(p_account_number)
  LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.find_wallet_recipient(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.transfer_wallet_funds_by_account(
  p_recipient_account_number text,
  p_amount numeric,
  p_description text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sender_wallet public.wallet_accounts%ROWTYPE;
  recipient_wallet public.wallet_accounts%ROWTYPE;
  recipient_id uuid;
  transfer_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in';
  END IF;
  IF p_recipient_account_number IS NULL OR trim(p_recipient_account_number) = '' THEN
    RAISE EXCEPTION 'Enter the recipient account number';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Transfer amount must be greater than zero';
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

  SELECT user_id INTO recipient_id
  FROM public.wallet_accounts
  WHERE account_number = trim(p_recipient_account_number)
  LIMIT 1;

  IF recipient_id IS NULL THEN
    RAISE EXCEPTION 'Recipient account number not found';
  END IF;
  IF recipient_id = auth.uid() THEN
    RAISE EXCEPTION 'Choose another registered user';
  END IF;

  INSERT INTO public.wallet_accounts (user_id, currency, balance)
  VALUES (recipient_id, sender_wallet.currency, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO recipient_wallet
  FROM public.wallet_accounts
  WHERE user_id = recipient_id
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
    sender_wallet.id, auth.uid(), recipient_id, 'transfer', 'confirmed', p_amount,
    sender_wallet.currency, 'transfer-' || gen_random_uuid()::text,
    COALESCE(NULLIF(trim(p_description), ''), 'Wallet transfer'),
    jsonb_build_object(
      'recipient_user_id', recipient_id,
      'recipient_account_number', trim(p_recipient_account_number)
    )
  ) RETURNING id INTO transfer_id;

  RETURN transfer_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.transfer_wallet_funds_by_account(text, numeric, text) TO authenticated;