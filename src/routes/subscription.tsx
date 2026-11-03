import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useAccess } from "@/hooks/useAccess";
import { toast } from "sonner";
import { Copy, CreditCard } from "lucide-react";
import { format as formatDate } from "date-fns";
import { PLANS, planMonths } from "@/lib/plans";
import { cn } from "@/lib/utils";


export const Route = createFileRoute("/subscription")({
  component: () => (<AppShell><Subscription /></AppShell>),
});

interface PaySettings { bank_name: string | null; account_number: string | null; account_name: string | null; amount_ngn: number; amount_usd: number; instructions: string | null }
interface Sub { status: string; active_until: string | null; plan: string; amount_usd: number }
interface Claim { id: string; reference: string | null; amount_paid: number | null; currency: string; status: string; created_at: string; requested_plan: string | null; proof_url: string | null }

function Subscription() {
  const { user } = useAuth();
  const { isOnFreeTrial, trialEndsAt } = useAccess();
  const [pay, setPay] = useState<PaySettings | null>(null);
  const [sub, setSub] = useState<Sub | null>(null);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [plan, setPlan] = useState<string>("monthly");
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState("");
  const [payerName, setPayerName] = useState("");
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const months = planMonths(plan);
  const planPriceNgn = pay ? Number(pay.amount_ngn) * months : 0;
  const planPriceUsd = pay ? Number(pay.amount_usd) * months : 0;

  const load = async () => {
    if (!user) return;
    const [{ data: ps }, { data: s }, { data: cs }] = await Promise.all([
      supabase.from("payment_settings").select("*").limit(1).maybeSingle(),
      supabase.from("subscriptions").select("status, active_until, plan, amount_usd").eq("user_id", user.id).maybeSingle(),
      supabase.from("payment_claims").select("id, reference, amount_paid, currency, status, created_at, requested_plan, proof_url").eq("user_id", user.id).order("created_at", { ascending: false }),
    ]);
    setPay(ps as PaySettings | null);
    setSub(s as Sub | null);
    setClaims((cs ?? []) as Claim[]);
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [user]);

  // Keep the amount field in sync with the selected plan's admin-set price.
  useEffect(() => {
    if (planPriceNgn > 0) setAmount(String(planPriceNgn));
  }, [planPriceNgn]);

  const copy = (txt: string) => { navigator.clipboard.writeText(txt); toast.success("Copied"); };

  const [walletBal, setWalletBal] = useState<number | null>(null);
  const [walletPaying, setWalletPaying] = useState(false);
  const loadWallet = async () => {
    if (!user) return;
    const { data } = await supabase.from("wallet_accounts").select("balance").eq("user_id", user.id).maybeSingle();
    setWalletBal(data ? Number(data.balance) : 0);
  };
  useEffect(() => { loadWallet(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [user]);

  const payWithWallet = async () => {
    if (walletBal !== null && walletBal < planPriceNgn) return toast.error("Insufficient wallet balance. Fund your wallet first.");
    if (!confirm(`Pay ₦${Math.round(planPriceNgn).toLocaleString()} from your wallet for this plan?`)) return;
    setWalletPaying(true);
    const { data, error } = await supabase.rpc("pay_subscription_with_wallet", { p_plan: plan });
    setWalletPaying(false);
    if (error) return toast.error(error.message);
    toast.success(`Subscription activated until ${formatDate(new Date(data as string), "PPP")}`);
    load(); loadWallet();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    let proofUrl: string | null = null;
    if (proof) {
      if (proof.size > 5 * 1024 * 1024) { setSubmitting(false); return toast.error("Proof must be under 5MB"); }
      const ext = proof.name.split(".").pop() ?? "jpg";
      const path = `${user.id}/payment-proof-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("product-images").upload(path, proof, { upsert: true, contentType: proof.type });
      if (upErr) { setSubmitting(false); return toast.error(upErr.message); }
      proofUrl = supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
    }
    const { error } = await supabase.from("payment_claims").insert({
      user_id: user.id,
      reference: reference.trim() || null,
      amount_paid: amount ? Number(amount) : null,
      currency: "NGN",
      payer_name: payerName.trim() || null,
      note: note.trim() || null,
      requested_plan: plan,
      proof_url: proofUrl,
    });
    setSubmitting(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Payment submitted. Admin will activate your selected plan shortly.");
      setReference(""); setNote(""); setPayerName(""); setProof(null);
      load();
    }
  };


  const isActive = sub?.status === "active" && sub.active_until && new Date(sub.active_until) > new Date();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><CreditCard className="h-6 w-6" /> Subscription</h1>
        <p className="text-sm text-muted-foreground">Every new account gets a free 1-month trial. After that, keep your access active by paying the monthly fee set by the admin.</p>
      </div>

      {isOnFreeTrial && trialEndsAt && (
        <Card className="border-primary/40 bg-primary/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">Free trial
              <Badge>Active</Badge>
            </CardTitle>
            <CardDescription>
              You're on the free 1-month trial. Trial ends {formatDate(new Date(trialEndsAt), "PPP")} ({Math.max(0, Math.ceil((new Date(trialEndsAt).getTime() - Date.now()) / 86400000))} days left). Pay below to continue without interruption.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">Status
            <Badge variant={isActive ? "default" : isOnFreeTrial ? "outline" : "secondary"}>{isActive ? "Active" : isOnFreeTrial ? "Trial" : (sub?.status ?? "inactive")}</Badge>
          </CardTitle>
          {sub?.active_until && (
            <CardDescription>Active until {formatDate(new Date(sub.active_until), "PPP")}</CardDescription>
          )}
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Choose your plan</CardTitle>
          <CardDescription>Prices come from the admin-set monthly rate and update automatically.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3">
            {PLANS.map((p) => {
              const selected = plan === p.key;
              const ngn = pay ? Number(pay.amount_ngn) * p.months : 0;
              const usd = pay ? Number(pay.amount_usd) * p.months : 0;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPlan(p.key)}
                  aria-pressed={selected}
                  className={cn(
                    "relative rounded-2xl border p-4 text-left transition-shadow hover:shadow-md",
                    selected ? "border-primary ring-2 ring-primary/40 bg-primary/5" : "bg-card",
                  )}
                >
                  {p.badge && (
                    <span className="absolute -top-2 right-3 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase text-primary-foreground">
                      {p.badge}
                    </span>
                  )}
                  <p className="font-semibold">{p.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{p.tagline}</p>
                  <p className="mt-3 text-2xl font-bold">{ngn > 0 ? `₦${Math.round(ngn).toLocaleString()}` : `$${usd}`}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.months} month{p.months > 1 ? "s" : ""} of full access
                  </p>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="border-primary/40">
        <CardHeader>
          <CardTitle>Pay instantly from your wallet</CardTitle>
          <CardDescription>
            Wallet balance: ₦{Math.round(walletBal ?? 0).toLocaleString()}. Your plan activates immediately — no approval needed.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button onClick={payWithWallet} disabled={walletPaying || !pay || planPriceNgn <= 0}>
            {walletPaying ? "Processing…" : `Pay ₦${Math.round(planPriceNgn).toLocaleString()} from wallet`}
          </Button>
          {walletBal !== null && walletBal < planPriceNgn && (
            <Button variant="outline" asChild><a href="/wallet">Fund wallet</a></Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pay by bank transfer</CardTitle>
          <CardDescription>Send the exact amount for your selected plan, then upload your proof of payment.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!pay ? <p className="text-sm text-muted-foreground">Loading…</p> : (
            <div className="grid gap-2 rounded-lg border p-4 text-sm">
              <Row label="Bank" value={pay.bank_name ?? "—"} />
              <Row label="Account number" value={pay.account_number ?? "—"} onCopy={pay.account_number ? () => copy(pay.account_number!) : undefined} />
              <Row label="Account name" value={pay.account_name ?? "—"} />
              <Row label={`Amount to pay (${months} month${months > 1 ? "s" : ""})`} value={`₦${Math.round(planPriceNgn).toLocaleString()}`} onCopy={() => copy(String(Math.round(planPriceNgn)))} />
              <Row label="Amount (USD)" value={`$${planPriceUsd}`} />
              {pay.instructions && <p className="mt-2 text-xs text-muted-foreground">{pay.instructions}</p>}
            </div>
          )}

          <form onSubmit={submit} className="grid gap-3 pt-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Payment reference / transaction ID</Label>
                <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. TRX-123456" required />
              </div>
              <div className="space-y-1">
                <Label>Amount paid (NGN)</Label>
                <Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Transfer name (name on the transfer)</Label>
              <Input value={payerName} onChange={(e) => setPayerName(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label>Payment proof (screenshot or receipt)</Label>
              <Input type="file" accept="image/*,application/pdf" onChange={(e) => setProof(e.target.files?.[0] ?? null)} />
              {proof && <p className="text-xs text-muted-foreground">{proof.name}</p>}
            </div>
            <div className="space-y-1">
              <Label>Note (optional)</Label>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
            </div>
            <Button type="submit" disabled={submitting}>{submitting ? "Submitting…" : "I have paid — submit payment"}</Button>
          </form>
        </CardContent>
      </Card>


      <Card>
        <CardHeader><CardTitle>My claims</CardTitle></CardHeader>
        <CardContent>
          {claims.length === 0 ? <p className="text-sm text-muted-foreground">No claims yet.</p> : (
            <ul className="divide-y text-sm">
              {claims.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-medium">{c.reference ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(new Date(c.created_at), "PP p")} · {c.currency} {Number(c.amount_paid ?? 0).toLocaleString()}
                      {c.requested_plan ? ` · ${c.requested_plan} plan` : ""}
                      {c.proof_url ? " · proof attached" : ""}
                    </div>

                  </div>
                  <Badge variant={c.status === "approved" ? "default" : c.status === "rejected" ? "destructive" : "secondary"}>{c.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value, onCopy }: { label: string; value: string; onCopy?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <span className="font-medium">{value}</span>
        {onCopy && <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={onCopy}><Copy className="h-3.5 w-3.5" /></Button>}
      </div>
    </div>
  );
}
