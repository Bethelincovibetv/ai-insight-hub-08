import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

const PRESETS = [1000, 5000, 10000, 50000];
const ngn = (v: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(v);

export function AdminFundWalletDialog({ user, onClose }: { user: { id: string; name: string } | null; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [wallet, setWallet] = useState<{ account_number: string; balance: number } | null>(null);

  useEffect(() => {
    setAmount(""); setNote(""); setWallet(null);
    if (!user) return;
    supabase.from("wallet_accounts").select("account_number, balance").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => setWallet(data));
  }, [user]);

  const submit = async () => {
    if (!user) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return toast.error("Enter a valid amount");
    setSaving(true);
    const { data, error } = await supabase.rpc("admin_fund_user_wallet", { p_user_id: user.id, p_amount: value, p_description: note });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(`${user.name}'s wallet credited. New balance: ${ngn(Number(data))}`);
    onClose();
  };

  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Fund wallet for {user?.name}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="rounded-lg bg-muted p-3 text-sm">
            <p>Account number: <span className="font-semibold">{wallet?.account_number || "Will be created"}</span></p>
            <p>Current balance: <span className="font-semibold">{ngn(Number(wallet?.balance ?? 0))}</span></p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => <Button key={p} type="button" size="sm" variant="outline" onClick={() => setAmount(String(p))}>{ngn(p)}</Button>)}
          </div>
          <div className="space-y-1"><Label>Amount (₦)</Label><Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div className="space-y-1"><Label>Reason / reference</Label><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Bank transfer verified" /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>{saving ? "Funding..." : "Fund wallet"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
