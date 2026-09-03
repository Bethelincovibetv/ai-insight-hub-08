import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Copy, Loader2, Phone, Plus, Send, Wallet as WalletIcon } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/wallet")({
  component: () => <AppShell><WalletPage /></AppShell>,
});

type WalletAccount = { id: string; balance: number; currency: string; account_number: string | null };
type Transaction = { id: string; type: string; status: string; amount: number; currency: string; description: string | null; created_at: string; recipient_user_id: string | null };
type Recipient = { user_id: string; full_name: string; phone: string | null; account_number: string };

const naira = (amount: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2 }).format(amount);

function WalletPage() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<WalletAccount | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [fundAmount, setFundAmount] = useState("");
  const [phone, setPhone] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [description, setDescription] = useState("");
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [loading, setLoading] = useState(true);
  const [funding, setFunding] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [sending, setSending] = useState(false);

  const loadWallet = async () => {
    if (!user) return;
    setLoading(true);
    const [{ data: account, error: accountError }, { data: txs, error: txError }] = await Promise.all([
      supabase.from("wallet_accounts").select("id,balance,currency,account_number").eq("user_id", user.id).maybeSingle(),
      supabase.from("wallet_transactions").select("id,type,status,amount,currency,description,created_at,recipient_user_id").or(`user_id.eq.${user.id},recipient_user_id.eq.${user.id}`).order("created_at", { ascending: false }).limit(50),
    ]);
    if (accountError) toast.error(accountError.message);
    if (txError) toast.error(txError.message);
    setWallet(account as WalletAccount | null);
    setTransactions((txs ?? []) as Transaction[]);
    setLoading(false);
  };

  useEffect(() => { void loadWallet(); }, [user?.id]);

  // Paystack redirects back to this page with ?reference=... . Verify server-side before showing success.
  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get("reference");
    if (!reference || !user) return;
    (async () => {
      const { data, error } = await supabase.functions.invoke("wallet-paystack", { body: { action: "verify", reference } });
      if (error) toast.error(error.message);
      else if (data?.ok) toast.success("Wallet funded successfully");
      else if (data?.status) toast.message(`Payment status: ${data.status}`);
      window.history.replaceState({}, "", "/wallet");
      await loadWallet();
    })();
  }, [user?.id]);

  const balance = useMemo(() => Number(wallet?.balance ?? 0), [wallet?.balance]);

  const fundWallet = async () => {
    const amount = Number(fundAmount);
    if (!Number.isFinite(amount) || amount < 100) return toast.error("Minimum funding amount is ₦100");
    setFunding(true);
    try {
      const { data, error } = await supabase.functions.invoke("wallet-paystack", { body: { action: "initialize", amount } });
      if (error) throw error;
      if (!data?.authorization_url) throw new Error(data?.error || "Unable to start Paystack checkout");
      window.location.assign(data.authorization_url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to start payment");
      setFunding(false);
    }
  };

  const lookupRecipient = async () => {
    if (!phone.trim()) return toast.error("Enter the recipient's phone number");
    setLookingUp(true);
    try {
      const { data, error } = await (supabase as any).rpc("find_wallet_recipient_by_phone", { p_phone: phone.trim() });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) throw new Error("No Track Sales wallet found for that phone number");
      setRecipient(row as Recipient);
    } catch (error) {
      setRecipient(null);
      toast.error(error instanceof Error ? error.message : "Recipient not found");
    } finally {
      setLookingUp(false);
    }
  };

  const sendMoney = async () => {
    const amount = Number(sendAmount);
    if (!recipient) return toast.error("Find and confirm the recipient first");
    if (!Number.isFinite(amount) || amount <= 0) return toast.error("Enter a valid transfer amount");
    if (amount > balance) return toast.error("Insufficient wallet balance");
    setSending(true);
    try {
      const { error } = await (supabase as any).rpc("transfer_wallet_funds_by_phone", { p_phone: recipient.phone ?? phone.trim(), p_amount: amount, p_description: description.trim() || null });
      if (error) throw error;
      toast.success(`Sent ${naira(amount)} to ${recipient.full_name}`);
      setPhone(""); setSendAmount(""); setDescription(""); setRecipient(null);
      await loadWallet();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Transfer failed");
    } finally {
      setSending(false);
    }
  };

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <p className="text-sm font-medium text-primary">Money</p>
        <h1 className="text-3xl font-bold tracking-tight">Wallet</h1>
        <p className="mt-1 text-sm text-muted-foreground">Fund your wallet with Paystack and send NGN to another Track Sales user by phone number.</p>
      </div>

      <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-primary/15 via-card to-card p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><WalletIcon className="h-4 w-4" /> Available balance</div>
            <div className="mt-2 text-4xl font-bold tracking-tight">{naira(balance)}</div>
          </div>
          <div className="rounded-xl border bg-background/70 px-4 py-3">
            <div className="text-xs text-muted-foreground">Wallet account number</div>
            <div className="mt-1 flex items-center gap-2 font-mono text-lg font-semibold">
              {wallet?.account_number ?? "Not generated"}
              {wallet?.account_number && <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { void navigator.clipboard.writeText(wallet.account_number!); toast.success("Account number copied"); }}><Copy className="h-4 w-4" /></Button>}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="p-5">
          <div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-primary/10 p-2 text-primary"><Plus className="h-5 w-5" /></div><div><h2 className="font-semibold">Fund Wallet</h2><p className="text-sm text-muted-foreground">Secure Paystack checkout</p></div></div>
          <Label htmlFor="fund-amount">Amount (NGN)</Label>
          <Input id="fund-amount" className="mt-2" inputMode="decimal" min="100" placeholder="e.g. 5000" value={fundAmount} onChange={(e) => setFundAmount(e.target.value)} />
          <Button className="mt-4 w-full" onClick={fundWallet} disabled={funding}>{funding ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowDownLeft className="mr-2 h-4 w-4" />} {funding ? "Opening Paystack…" : "Fund with Paystack"}</Button>
        </Card>

        <Card className="p-5">
          <div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-primary/10 p-2 text-primary"><Send className="h-5 w-5" /></div><div><h2 className="font-semibold">Send Money</h2><p className="text-sm text-muted-foreground">Send to a registered phone number</p></div></div>
          <Label htmlFor="recipient-phone">Recipient phone number</Label>
          <div className="mt-2 flex gap-2"><div className="relative flex-1"><Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input id="recipient-phone" className="pl-9" inputMode="tel" placeholder="080… or +234…" value={phone} onChange={(e) => { setPhone(e.target.value); setRecipient(null); }} /></div><Button variant="outline" onClick={lookupRecipient} disabled={lookingUp}>{lookingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : "Find"}</Button></div>
          {recipient && <div className="mt-3 rounded-xl border bg-muted/30 p-3"><div className="text-sm text-muted-foreground">Send to</div><div className="font-semibold">{recipient.full_name}</div><div className="text-sm text-muted-foreground">{recipient.phone ?? phone}</div></div>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2"><div><Label htmlFor="send-amount">Amount (NGN)</Label><Input id="send-amount" className="mt-2" inputMode="decimal" placeholder="e.g. 1000" value={sendAmount} onChange={(e) => setSendAmount(e.target.value)} /></div><div><Label htmlFor="send-description">Description</Label><Input id="send-description" className="mt-2" placeholder="Optional" value={description} onChange={(e) => setDescription(e.target.value)} /></div></div>
          <Button className="mt-4 w-full" onClick={sendMoney} disabled={sending || !recipient}>{sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowUpRight className="mr-2 h-4 w-4" />} {sending ? "Sending…" : "Send Money"}</Button>
        </Card>
      </div>

      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold">Transaction history</h2><p className="text-sm text-muted-foreground">Wallet funding and transfers</p></div></div>
        {transactions.length === 0 ? <div className="py-10 text-center text-sm text-muted-foreground">No wallet transactions yet.</div> : <div className="divide-y">{transactions.map((tx) => { const incoming = tx.recipient_user_id === user?.id; const isFunding = tx.type === "funding"; const positive = isFunding || incoming; return <div key={tx.id} className="flex items-center justify-between gap-3 py-4"><div className="flex min-w-0 items-center gap-3"><div className="rounded-full bg-muted p-2">{positive ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}</div><div className="min-w-0"><div className="truncate font-medium">{tx.description || (isFunding ? "Wallet funding" : incoming ? "Money received" : "Money sent")}</div><div className="text-xs text-muted-foreground">{new Date(tx.created_at).toLocaleString("en-NG")} · {tx.status}</div></div></div><div className={`shrink-0 font-semibold ${positive ? "text-emerald-600" : "text-foreground"}`}>{positive ? "+" : "−"}{naira(Number(tx.amount))}</div></div> })}</div>}
      </Card>
    </div>
  );
}
