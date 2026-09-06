import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Copy, History, Send, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAccess } from "@/hooks/useAccess";
import { useAuth } from "@/hooks/useAuth";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { supabase } from "@/integrations/supabase/client";
import {
  ensureWalletAccount,
  initializeWalletFunding,
  transferWalletFunds,
  verifyWalletFunding,
} from "@/lib/wallet.functions";

export const Route = createFileRoute("/wallet")({
  head: () => ({
    meta: [
      { title: "Wallet — TrackSalesAI" },
      { name: "description", content: "Fund your TrackSalesAI wallet and transfer money securely by account number." },
      { property: "og:title", content: "Wallet — TrackSalesAI" },
      { property: "og:description", content: "Fund your wallet and transfer money securely by account number." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <AppShell>
      <WalletPage />
    </AppShell>
  ),
});

type WalletAccount = {
  id: string;
  account_number: string;
  balance: number;
  currency: string;
};

type WalletTransaction = {
  id: string;
  type: string;
  status: string;
  amount: number;
  currency: string;
  provider: string | null;
  provider_reference: string | null;
  description: string | null;
  recipient_user_id: string | null;
  created_at: string;
};

function WalletPage() {
  const { user } = useAuth();
  const { isAdmin } = useAccess();
  const { isEnabled } = usePlatformSettings();
  const [wallet, setWallet] = useState<WalletAccount | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [fundAmount, setFundAmount] = useState(1000);
  const [recipientAccountNumber, setRecipientAccountNumber] = useState("");
  const [recipientName, setRecipientName] = useState<string | null>(null);
  const [transferAmount, setTransferAmount] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [funding, setFunding] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const currency = wallet?.currency ?? "NGN";
  const formatMoney = (value: number) =>
    new Intl.NumberFormat("en-NG", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);

  const loadWallet = async () => {
    if (!user) return;
    const [{ data: account, error: accountError }, { data: history, error: historyError }] = await Promise.all([
      supabase.from("wallet_accounts").select("id, account_number, balance, currency").eq("user_id", user.id).maybeSingle(),
      supabase
        .from("wallet_transactions")
        .select("id, type, status, amount, currency, provider, provider_reference, description, recipient_user_id, created_at")
        .or(`user_id.eq.${user.id},recipient_user_id.eq.${user.id}`)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    if (accountError || historyError) {
      toast.error("Could not load your wallet right now.");
      setLoading(false);
      return;
    }
    setWallet(account as WalletAccount | null);
    setTransactions((history ?? []) as WalletTransaction[]);
    setLoading(false);
  };

  useEffect(() => {
    if (!user || !isEnabled("wallet")) {
      setLoading(false);
      return;
    }
    void (async () => {
      try {
        const account = await ensureWalletAccount();
        setWallet(account as WalletAccount);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not create your wallet.");
      }
      await loadWallet();
    })();
    // Paystack returns to /wallet?reference=... after checkout.
    const reference = new URLSearchParams(window.location.search).get("reference");
    if (reference) {
      setVerifying(true);
      void verifyWalletFunding({ data: { reference } })
        .then((result) => {
          toast.success(`${formatMoney(result.amount)} added to your wallet.`);
          window.history.replaceState({}, "", "/wallet");
          return loadWallet();
        })
        .catch((error) => toast.error(error instanceof Error ? error.message : "Could not verify payment."))
        .finally(() => setVerifying(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isEnabled]);

  useEffect(() => {
    const channel = supabase
      .channel("wallet-live-history")
      .on("postgres_changes", { event: "*", schema: "public", table: "wallet_accounts" }, () => void loadWallet())
      .on("postgres_changes", { event: "*", schema: "public", table: "wallet_transactions" }, () => void loadWallet())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const startFunding = async () => {
    setFunding(true);
    try {
      const result = await initializeWalletFunding({ data: { amount: Number(fundAmount) } });
      window.location.assign(result.authorizationUrl);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open Paystack.");
      setFunding(false);
    }
  };

  const lookupRecipient = async () => {
    setRecipientName(null);
    if (!/^\d{10}$/.test(recipientAccountNumber)) return;
    const { data, error } = await supabase.rpc("find_wallet_recipient", {
      p_account_number: recipientAccountNumber,
    });
    const recipient = data?.[0];
    if (error || !recipient) {
      toast.error("No wallet was found with that account number.");
      return;
    }
    setRecipientName(recipient.display_name);
  };

  const sendMoney = async (event: React.FormEvent) => {
    event.preventDefault();
    setTransferring(true);
    try {
      await transferWalletFunds({
        data: {
          recipientAccountNumber,
          amount: Number(transferAmount),
          description,
        },
      });
      toast.success("Transfer sent successfully.");
      setRecipientAccountNumber("");
      setRecipientName(null);
      setTransferAmount("");
      setDescription("");
      await loadWallet();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Transfer could not be completed.");
    } finally {
      setTransferring(false);
    }
  };

  const copyAccount = async () => {
    if (!wallet?.account_number) return;
    await navigator.clipboard.writeText(wallet.account_number);
    toast.success("Account number copied.");
  };

  const visibleHistory = useMemo(() => transactions, [transactions]);

  if (!isEnabled("wallet") && !isAdmin) {
    return <div className="rounded-2xl border bg-card p-8 text-center text-muted-foreground">Wallet is currently unavailable.</div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Money centre</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Wallet</h1>
        <p className="mt-1 text-muted-foreground">Fund your account and send money to any TrackSalesAI wallet.</p>
      </div>

      {verifying && <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">Confirming your Paystack payment…</div>}

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="overflow-hidden border-primary/20 bg-primary/[0.04]">
          <CardHeader>
            <CardDescription>Available balance</CardDescription>
            <CardTitle className="text-4xl">{loading ? "…" : formatMoney(Number(wallet?.balance ?? 0))}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border bg-background/70 px-3 py-2 text-sm">
              <WalletCards className="h-4 w-4 text-primary" />
              <span className="text-muted-foreground">Account</span>
              <span className="font-semibold tabular-nums">{wallet?.account_number ?? "Preparing…"}</span>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={copyAccount} disabled={!wallet?.account_number}>
              <Copy className="mr-2 h-4 w-4" /> Copy number
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ArrowDownToLine className="h-5 w-5 text-primary" /> Fund wallet</CardTitle>
            <CardDescription>Pay securely through Paystack. Your wallet is credited after verification.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Label htmlFor="fund-amount">Amount (NGN)</Label>
            <Input id="fund-amount" type="number" min="100" step="100" value={fundAmount} onChange={(event) => setFundAmount(Number(event.target.value))} />
            <Button className="w-full" onClick={startFunding} disabled={funding || verifying}>
              {funding ? "Opening Paystack…" : "Continue to Paystack"}
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ArrowUpFromLine className="h-5 w-5 text-primary" /> Send money</CardTitle>
            <CardDescription>Use the recipient’s 10-digit wallet account number.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={sendMoney}>
              <div className="space-y-2">
                <Label htmlFor="recipient-account">Recipient account number</Label>
                <div className="flex gap-2">
                  <Input id="recipient-account" inputMode="numeric" maxLength={10} value={recipientAccountNumber} onChange={(event) => setRecipientAccountNumber(event.target.value.replace(/\D/g, ""))} placeholder="10 digits" required />
                  <Button type="button" variant="outline" onClick={lookupRecipient}>Find</Button>
                </div>
                {recipientName && <p className="text-sm text-primary">Sending to <span className="font-semibold">{recipientName}</span></p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="transfer-amount">Amount (NGN)</Label>
                <Input id="transfer-amount" type="number" min="1" step="0.01" value={transferAmount} onChange={(event) => setTransferAmount(event.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="transfer-note">Note (optional)</Label>
                <Textarea id="transfer-note" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What is this transfer for?" rows={2} />
              </div>
              <Button type="submit" className="w-full" disabled={transferring}>
                <Send className="mr-2 h-4 w-4" /> {transferring ? "Sending…" : "Send money"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><History className="h-5 w-5 text-primary" /> Recent activity</CardTitle>
            <CardDescription>Your funding and transfer history.</CardDescription>
          </CardHeader>
          <CardContent>
            {visibleHistory.length === 0 ? <p className="text-sm text-muted-foreground">No wallet activity yet.</p> : (
              <div className="space-y-3">
                {visibleHistory.map((transaction) => {
                  const incoming = transaction.recipient_user_id === user?.id;
                  return (
                    <div key={transaction.id} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{incoming ? "Received transfer" : transaction.description ?? (transaction.type === "funding" ? "Wallet funding" : "Wallet transfer")}</p>
                        <p className="text-xs text-muted-foreground">{new Date(transaction.created_at).toLocaleString()} · {transaction.provider_reference ?? transaction.type}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className={incoming ? "font-semibold text-primary" : "font-semibold"}>{incoming ? "+" : transaction.type === "funding" ? "+" : "-"}{formatMoney(Number(transaction.amount))}</p>
                        <Badge variant={transaction.status === "confirmed" ? "default" : "secondary"}>{transaction.status}</Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}