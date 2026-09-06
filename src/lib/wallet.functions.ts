import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type PaystackInitializeResponse = {
  status: boolean;
  message?: string;
  data?: { authorization_url: string; access_code: string; reference: string };
};

type PaystackVerifyResponse = {
  status: boolean;
  message?: string;
  data?: { status: string; amount: number; currency: string; reference: string };
};

function getPaystackKey() {
  const key = process.env["PAYSTACK_SECRET_KEY"];
  if (!key) throw new Error("Payments are not configured yet.");
  return key;
}

function getCallbackUrl() {
  const request = getRequest();
  const forwardedProto = request?.headers.get("x-forwarded-proto") ?? "https";
  const forwardedHost = request?.headers.get("x-forwarded-host") ?? request?.headers.get("host");
  if (!forwardedHost) return undefined;
  return `${forwardedProto.split(",")[0].trim()}://${forwardedHost}/wallet`;
}

export const ensureWalletAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: existing, error: readError } = await context.supabase
      .from("wallet_accounts")
      .select("id, user_id, account_number, balance, currency, created_at, updated_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (readError) throw new Error("Could not load your wallet.");
    if (existing) return existing;

    const { data: created, error: createError } = await context.supabase
      .from("wallet_accounts")
      .insert({ user_id: context.userId, account_number: "0000000000", currency: "NGN", balance: 0 })
      .select("id, user_id, account_number, balance, currency, created_at, updated_at")
      .single();
    if (createError || !created) throw new Error("Could not create your wallet.");
    return created;
  });

export const initializeWalletFunding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { amount: number }) => {
    if (!Number.isFinite(data.amount) || data.amount < 100 || data.amount > 100_000_000) {
      throw new Error("Enter an amount between ₦100 and ₦100,000,000.");
    }
    return { amount: Math.round(data.amount * 100) / 100 };
  })
  .handler(async ({ data, context }) => {
    const { data: pending, error: pendingError } = await context.supabase.rpc("create_wallet_funding", {
      p_amount: data.amount,
    });
    const pendingRow = pending?.[0];
    if (pendingError || !pendingRow) {
      throw new Error(pendingError?.message ?? "Could not start wallet funding.");
    }

    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getPaystackKey()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: context.claims.email,
        amount: Math.round(data.amount * 100),
        currency: "NGN",
        reference: pendingRow.reference,
        callback_url: getCallbackUrl(),
        metadata: { wallet_transaction_id: pendingRow.transaction_id, user_id: context.userId },
      }),
    });
    const result = (await response.json().catch(() => null)) as PaystackInitializeResponse | null;
    if (!response.ok || !result?.status || !result.data?.authorization_url) {
      console.error("Paystack initialization failed", response.status, result?.message);
      throw new Error("Could not open Paystack. Please try again.");
    }

    return { authorizationUrl: result.data.authorization_url, reference: result.data.reference };
  });

export const verifyWalletFunding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { reference: string }) => {
    const reference = data.reference.trim();
    if (!reference || reference.length > 120) throw new Error("A valid payment reference is required.");
    return { reference };
  })
  .handler(async ({ data, context }) => {
    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(data.reference)}`, {
      headers: { Authorization: `Bearer ${getPaystackKey()}` },
    });
    const result = (await response.json().catch(() => null)) as PaystackVerifyResponse | null;
    if (!response.ok || !result?.status || result.data?.status !== "success") {
      throw new Error("This payment has not been confirmed yet.");
    }

    const { error } = await context.supabase.rpc("confirm_wallet_funding", { p_reference: data.reference });
    if (error) {
      console.error("Wallet funding confirmation failed", error.message);
      throw new Error("Payment was received, but wallet crediting needs a retry. Please contact support.");
    }
    return { ok: true, reference: data.reference, amount: (result.data?.amount ?? 0) / 100 };
  });

export const transferWalletFunds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { recipientAccountNumber: string; amount: number; description?: string }) => {
    const recipientAccountNumber = data.recipientAccountNumber.trim();
    const description = data.description?.trim().slice(0, 160) || undefined;
    if (!/^\d{10}$/.test(recipientAccountNumber)) throw new Error("Enter a valid 10-digit account number.");
    if (!Number.isFinite(data.amount) || data.amount <= 0 || data.amount > 100_000_000) {
      throw new Error("Enter a valid transfer amount.");
    }
    return { recipientAccountNumber, amount: Math.round(data.amount * 100) / 100, description };
  })
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("transfer_wallet_funds_by_account", {
      p_recipient_account_number: data.recipientAccountNumber,
      p_amount: data.amount,
      p_description: data.description,
    });
    if (error) throw new Error(error.message.replace(/^.*detail:\s*/i, "").trim());
    return { ok: true };
  });