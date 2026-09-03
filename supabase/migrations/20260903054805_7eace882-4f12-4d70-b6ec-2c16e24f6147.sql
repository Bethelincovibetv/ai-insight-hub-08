ALTER TABLE public.wallet_accounts
  ALTER COLUMN account_number DROP DEFAULT;

CREATE OR REPLACE FUNCTION public.set_wallet_account_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.account_number IS NULL OR trim(NEW.account_number) = '' THEN
    NEW.account_number := public.generate_wallet_account_number();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_wallet_account_number ON public.wallet_accounts;
CREATE TRIGGER set_wallet_account_number
  BEFORE INSERT ON public.wallet_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_wallet_account_number();

CREATE OR REPLACE FUNCTION public.transfer_wallet_funds_by_account(
  p_sender_user_id uuid,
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
  IF p_sender_user_id IS NULL THEN
    RAISE EXCEPTION 'Sender account is required';
  END IF;
  IF p_recipient_account_number IS NULL OR trim(p_recipient_account_number) = '' THEN
    RAISE EXCEPTION 'Enter the recipient account number';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Transfer amount must be greater than zero';
  END IF;

  SELECT * INTO sender_wallet
  FROM public.wallet_accounts
  WHERE user_id = p_sender_user_id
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
  IF recipient_id = p_sender_user_id THEN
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
    sender_wallet.id, p_sender_user_id, recipient_id, 'transfer', 'confirmed', p_amount,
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

REVOKE EXECUTE ON FUNCTION public.generate_wallet_account_number() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_wallet_account_number() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.find_wallet_recipient(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.transfer_wallet_funds_by_account(text, numeric, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.transfer_wallet_funds_by_account(uuid, text, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_wallet_account_number() TO service_role;
GRANT EXECUTE ON FUNCTION public.set_wallet_account_number() TO service_role;
GRANT EXECUTE ON FUNCTION public.find_wallet_recipient(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.transfer_wallet_funds_by_account(uuid, text, numeric, text) TO service_role;