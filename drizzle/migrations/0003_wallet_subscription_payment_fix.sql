CREATE OR REPLACE FUNCTION public.pay_subscription_with_wallet(p_plan text)
RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_months int;
  v_price numeric;
  v_usd numeric;
  v_wallet public.wallet_accounts%ROWTYPE;
  v_current timestamptz;
  v_until timestamptz;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  v_months := CASE p_plan WHEN 'monthly' THEN 1 WHEN '2month' THEN 2 WHEN 'annual' THEN 12 ELSE NULL END;
  IF v_months IS NULL THEN RAISE EXCEPTION 'Invalid plan'; END IF;
  SELECT amount_ngn * v_months, amount_usd * v_months INTO v_price, v_usd FROM public.payment_settings LIMIT 1;
  IF v_price IS NULL OR v_price <= 0 THEN RAISE EXCEPTION 'Subscription price not set'; END IF;

  SELECT * INTO v_wallet FROM public.wallet_accounts WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wallet not found'; END IF;
  IF v_wallet.balance < v_price THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;

  UPDATE public.wallet_accounts SET balance = balance - v_price, updated_at = now() WHERE id = v_wallet.id;
  INSERT INTO public.wallet_transactions (wallet_id, user_id, type, status, amount, currency, provider, description, metadata)
  VALUES (v_wallet.id, v_uid, 'subscription_payment', 'confirmed', v_price, 'NGN', 'wallet',
          'Subscription: ' || p_plan || ' plan', jsonb_build_object('plan', p_plan, 'months', v_months));

  SELECT active_until INTO v_current FROM public.subscriptions WHERE user_id = v_uid;
  v_until := GREATEST(COALESCE(v_current, now()), now()) + make_interval(months => v_months);

  INSERT INTO public.subscriptions (user_id, plan, amount_usd, status, active_until, activated_at)
  VALUES (v_uid, p_plan, v_usd, 'active', v_until, now())
  ON CONFLICT (user_id) DO UPDATE SET plan = EXCLUDED.plan, amount_usd = EXCLUDED.amount_usd,
    status = 'active', active_until = EXCLUDED.active_until, activated_at = now(), updated_at = now();
  RETURN v_until;
END $$;
REVOKE ALL ON FUNCTION public.pay_subscription_with_wallet(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pay_subscription_with_wallet(text) TO authenticated;