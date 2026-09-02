REVOKE EXECUTE ON FUNCTION public.confirm_wallet_funding(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.transfer_wallet_funds(uuid, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_wallet_funding(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.transfer_wallet_funds(uuid, numeric, text) TO service_role;