import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });
const requiredEnv = (name: string) => { const value = Deno.env.get(name); if (!value) throw new Error(`${name} is not configured`); return value; };

async function paystack(path: string, init?: RequestInit) {
  const response = await fetch(`https://api.paystack.co${path}`, { ...init, headers: { Authorization: `Bearer ${requiredEnv("PAYSTACK_SECRET_KEY")}`, "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const data = await response.json();
  if (!response.ok || data?.status === false) throw new Error(data?.message || "Paystack request failed");
  return data;
}

async function sha512Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-512", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function getAuthenticatedUser(req: Request, supabaseUrl: string, anonKey: string) {
  const authorization = req.headers.get("Authorization");
  if (!authorization) throw new Error("Unauthorized");
  const client = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("Unauthorized");
  return data.user;
}

async function confirmFunding(admin: ReturnType<typeof createClient>, reference: string, amountKobo: number) {
  const { data, error } = await admin.rpc("confirm_wallet_funding_service", { p_reference: reference, p_amount: amountKobo, p_currency: "NGN" });
  if (error) throw new Error(error.message);
  return data as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const SUPABASE_URL = requiredEnv("SUPABASE_URL");
    const SERVICE_ROLE = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
    const ANON_KEY = requiredEnv("SUPABASE_ANON_KEY");
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const rawBody = await req.text();
    const signature = req.headers.get("x-paystack-signature") ?? "";

    // A signed request is a direct Paystack webhook. Verify the raw body before parsing it.
    if (signature) {
      const expected = await sha512Hex(rawBody);
      if (signature !== expected) return json({ error: "Invalid signature" }, 401);
      const event = JSON.parse(rawBody);
      if (event.event === "charge.success" && event.data?.reference && Number(event.data?.amount) > 0 && event.data?.currency === "NGN") {
        await confirmFunding(admin, String(event.data.reference), Number(event.data.amount));
      }
      return json({ received: true });
    }

    const body = JSON.parse(rawBody);
    const action = String(body.action ?? "");
    const user = await getAuthenticatedUser(req, SUPABASE_URL, ANON_KEY);

    if (action === "initialize") {
      const amountNaira = Number(body.amount);
      if (!Number.isFinite(amountNaira) || amountNaira < 100 || amountNaira > 10000000) return json({ error: "Enter an amount between ₦100 and ₦10,000,000" }, 400);
      const amountKobo = Math.round(amountNaira * 100);
      const reference = `wallet_${user.id}_${crypto.randomUUID().replaceAll("-", "")}`;
      const { data: wallet, error: walletError } = await admin.from("wallet_accounts").select("id").eq("user_id", user.id).maybeSingle();
      if (walletError) throw walletError;
      if (!wallet) return json({ error: "Your wallet is not ready yet" }, 400);
      const { error: txError } = await admin.from("wallet_transactions").insert({ wallet_id: wallet.id, user_id: user.id, type: "funding", status: "pending", amount: amountNaira.toFixed(2), currency: "NGN", provider: "paystack", provider_reference: reference, description: "Wallet funding via Paystack", metadata: { amount_kobo: amountKobo, initiated_by: user.id } });
      if (txError) throw txError;
      try {
        const callbackUrl = new URL("/wallet", req.headers.get("origin") || "https://localhost").toString();
        const initialized = await paystack("/transaction/initialize", { method: "POST", body: JSON.stringify({ email: user.email, amount: amountKobo, currency: "NGN", reference, callback_url: callbackUrl, metadata: { wallet_user_id: user.id, purpose: "wallet_funding" } }) });
        return json({ authorization_url: initialized.data.authorization_url, access_code: initialized.data.access_code, reference });
      } catch (error) {
        await admin.from("wallet_transactions").update({ status: "failed", metadata: { amount_kobo: amountKobo, error: error instanceof Error ? error.message : "Paystack initialization failed" } }).eq("provider_reference", reference);
        throw error;
      }
    }

    if (action === "verify") {
      const reference = String(body.reference ?? "").trim();
      if (!reference) return json({ error: "Payment reference is required" }, 400);
      const { data: tx, error: txError } = await admin.from("wallet_transactions").select("id,user_id,amount,status,currency,provider").eq("provider_reference", reference).eq("type", "funding").maybeSingle();
      if (txError) throw txError;
      if (!tx || tx.user_id !== user.id || tx.provider !== "paystack") return json({ error: "Funding transaction not found" }, 404);
      if (tx.status === "confirmed") return json({ ok: true, status: "confirmed", transaction_id: tx.id });
      const verified = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);
      const payment = verified.data;
      if (payment.status !== "success" || payment.currency !== "NGN") {
        await admin.from("wallet_transactions").update({ status: "failed", metadata: { paystack_status: payment.status ?? "failed" } }).eq("id", tx.id).eq("status", "pending");
        return json({ ok: false, status: payment.status ?? "failed" });
      }
      if (Number(payment.amount) !== Math.round(Number(tx.amount) * 100)) return json({ error: "Payment amount does not match the wallet funding request" }, 400);
      const transactionId = await confirmFunding(admin, reference, Number(payment.amount));
      return json({ ok: true, status: "confirmed", transaction_id: transactionId });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Server error" }, 500);
  }
});
