-- Production wallet extensions: phone-based recipient lookup and server-side funding confirmation.
-- The existing generated wallet account_number remains unchanged.

CREATE OR REPLACE FUNCTION public.normalize_wallet_phone(p_phone text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  digits text := regexp_replace(COALESCE(p_phone, ''), '\\D', '', 'g');
BEGIN
  IF digits = '' THEN RETURN ''; END IF;
  IF length(digits) = 13 AND left(digits, 3) = '234' THEN
    RETURN '0' || right(digits, 10);
  END IF;
  IF length(digits) = 10 THEN
    RETURN '0' || digits;
  END IF;
  RETURN digits;
END;
$$;

CREATE OR REPLACE FUNCTION public.find_wallet_recipient_by_phone(p_phone text)
RETURNS TABLE(user_id uuid, full_name text, phone text, account_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  normalized text := public.normalize_wallet_phone(p_phone);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in';
  END IF;
  IF normalized = '' THEN
    RAISE EXCEPTION 'Enter a valid phone number';
  END IF;

  RETURN QUERY
  SELECT p.id, COALESCE(NULLIF(trim(p.full_name), ''), NULLIF(trim(p.business_name), ''), 'Track Sales user')::text,
         p.phone, wa.account_number
  FROM public.profiles p
  JOIN public.wallet_accounts wa ON wa.user_id = p.id
  WHERE public.normalize_wallet_phone(p.phone) = normalized
    AND p.id <> auth.uid()
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.transfer_wallet_funds_by_phone(
  p_phone text,
  p_amount numeric,
  p_description text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recipient record;
  sender_wallet public.wallet_accounts%ROWTYPE;
  recipient_wallet public.wallet_accounts%ROWTYPE;
  transfer_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'You must be signed in'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Transfer amount must be greater than zero'; END IF;

  SELECT * INTO recipient
  FROM public.find_wallet_recipient_by_phone(p_phone);
  IF recipient.user_id IS NULL THEN RAISE EXCEPTION 'No wallet found for that phone number'; END IF;

  SELECT * INTO sender_wallet FROM public.wallet_accounts WHERE user_id = auth.uid() FOR UPDATE;
  IF sender_wallet.id IS NULL THEN RAISE EXCEPTION 'Your wallet is not ready yet'; END IF;
  IF sender_wallet.currency <> 'NGN' THEN RAISE EXCEPTION 'Only NGN transfers are currently supported'; END IF;
  IF sender_wallet.balance < p_amount THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;

  SELECT * INTO recipient_wallet FROM public.wallet_accounts WHERE user_id = recipient.user_id FOR UPDATE;
  IF recipient_wallet.id IS NULL THEN RAISE EXCEPTION 'Recipient wallet is not ready yet'; END IF;

  UPDATE public.wallet_accounts SET balance = balance - p_amount, updated_at = now() WHERE id = sender_wallet.id;
  UPDATE public.wallet_accounts SET balance = balance + p_amount, updated_at = now() WHERE id = recipient_wallet.id;

  INSERT INTO public.wallet_transactions (
    wallet_id, user_id, recipient_user_id, type, status, amount, currency,
    provider_reference, description, metadata
  ) VALUES (
    sender_wallet.id, auth.uid(), recipient.user_id, 'transfer', 'confirmed', p_amount,
    sender_wallet.currency, 'transfer-' || gen_random_uuid()::text,
    COALESCE(NULLIF(trim(p_description), ''), 'Wallet transfer'),
    jsonb_build_object('recipient_phone', recipient.phone, 'recipient_user_id', recipient.user_id)
  ) RETURNING id INTO transfer_id;

  RETURN transfer_id;
END;
$$;

-- Service-role-only atomic confirmation for Paystack verification/webhooks.
CREATE OR REPLACE FUNCTION public.confirm_wallet_funding_service(
  p_reference text,
  p_amount numeric,
  p_currency text DEFAULT 'NGN'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tx public.wallet_transactions%ROWTYPE;
  credited_id uuid;
BEGIN
  IF p_reference IS NULL OR trim(p_reference) = '' THEN RAISE EXCEPTION 'Payment reference is required'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Payment amount must be greater than zero'; END IF;
  SELECT * INTO tx FROM public.wallet_transactions WHERE provider_reference = trim(p_reference) AND type = 'funding' FOR UPDATE;
  IF tx.id IS NULL THEN RAISE EXCEPTION 'Funding transaction not found'; END IF;
  IF tx.status = 'confirmed' THEN RETURN tx.id; END IF;
  IF tx.status <> 'pending' THEN RAISE EXCEPTION 'Funding transaction is not pending'; END IF;
  IF tx.currency <> upper(COALESCE(p_currency, 'NGN')) THEN RAISE EXCEPTION 'Currency mismatch'; END IF;
  IF tx.amount <> round((p_amount / 100.0)::numeric, 2) THEN RAISE EXCEPTION 'Payment amount mismatch'; END IF;

  UPDATE public.wallet_accounts SET balance = balance + tx.amount, updated_at = now()
  WHERE id = tx.wallet_id RETURNING id INTO credited_id;
  IF credited_id IS NULL THEN RAISE EXCEPTION 'Wallet not found'; END IF;

  UPDATE public.wallet_transactions
  SET status = 'confirmed', metadata = metadata || jsonb_build_object('credited_at', now())
  WHERE id = tx.id;
  RETURN tx.id;
END;
$$;

REVOKE ALL ON FUNCTION public.normalize_wallet_phone(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.find_wallet_recipient_by_phone(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transfer_wallet_funds_by_phone(text, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.confirm_wallet_funding_service(text, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_wallet_recipient_by_phone(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_wallet_funds_by_phone(text, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_wallet_funding_service(text, numeric, text) TO service_role;
