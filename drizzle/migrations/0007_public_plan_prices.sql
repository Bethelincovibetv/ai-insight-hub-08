CREATE OR REPLACE FUNCTION public.get_public_plan_prices()
RETURNS TABLE(amount_ngn numeric, amount_usd numeric, price_monthly_ngn numeric, price_2month_ngn numeric, price_annual_ngn numeric, price_monthly_usd numeric, price_2month_usd numeric, price_annual_usd numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT amount_ngn, amount_usd, price_monthly_ngn, price_2month_ngn, price_annual_ngn, price_monthly_usd, price_2month_usd, price_annual_usd
  FROM public.payment_settings ORDER BY updated_at DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.get_public_plan_prices() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_plan_prices() TO anon, authenticated;