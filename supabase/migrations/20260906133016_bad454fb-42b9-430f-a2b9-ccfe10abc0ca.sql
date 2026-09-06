REVOKE ALL ON FUNCTION public.create_wallet_funding(numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_wallet_funding(numeric) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_wallet_funding(numeric) TO authenticated;

REVOKE ALL ON FUNCTION public.confirm_wallet_funding(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.confirm_wallet_funding(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.confirm_wallet_funding(text) TO authenticated;

REVOKE ALL ON FUNCTION public.find_wallet_recipient(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.find_wallet_recipient(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.find_wallet_recipient(text) TO authenticated;

REVOKE ALL ON FUNCTION public.transfer_wallet_funds_by_account(text, numeric, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.transfer_wallet_funds_by_account(text, numeric, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.transfer_wallet_funds_by_account(text, numeric, text) TO authenticated;

REVOKE ALL ON FUNCTION public.transfer_wallet_funds(uuid, numeric, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.transfer_wallet_funds(uuid, numeric, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.transfer_wallet_funds(uuid, numeric, text) TO authenticated;