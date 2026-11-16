import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { PLANS, planMonths, planPrice, type PriceSettings } from "@/lib/plans";

interface Props { target: { id: string; name: string } | null; onClose: () => void; onDone?: () => void }

export function AdminSubscribeDialog({ target, onClose, onDone }: Props) {
  const { user } = useAuth();
  const [plan, setPlan] = useState("monthly");
  const [months, setMonths] = useState(1);
  const [settings, setSettings] = useState<PriceSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    setPlan("monthly"); setMonths(1);
    supabase.from("payment_settings").select("*").limit(1).maybeSingle().then(({ data }) => setSettings(data as PriceSettings | null));
  }, [target]);

  const submit = async () => {
    if (!target || !user) return;
    const m = Math.max(1, Math.floor(months));
    setSaving(true);
    const now = new Date();
    const { data: existing } = await supabase.from("subscriptions").select("id, active_until").eq("user_id", target.id).maybeSingle();
    const base = existing?.active_until && new Date(existing.active_until) > now ? new Date(existing.active_until) : now;
    const until = new Date(base); until.setMonth(until.getMonth() + m);
    const payload = { user_id: target.id, status: "active", active_until: until.toISOString(), activated_by: user.id, activated_at: now.toISOString(), plan, amount_usd: settings ? planPrice(settings, plan, "usd") : 0 };
    const { error } = existing
      ? await supabase.from("subscriptions").update(payload).eq("user_id", target.id)
      : await supabase.from("subscriptions").insert(payload);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(`${target.name} subscribed until ${until.toLocaleDateString()}`);
    onDone?.(); onClose();
  };

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Subscribe {target?.name}</DialogTitle>
          <DialogDescription>Activate a plan directly. No payment or request from the user is needed. Time is added on top of any active plan.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Plan</Label>
            <Select value={plan} onValueChange={(v) => { setPlan(v); setMonths(planMonths(v)); }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{PLANS.map((p) => <SelectItem key={p.key} value={p.key}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Number of months</Label>
            <Input type="number" min={1} value={months} onChange={(e) => setMonths(Number(e.target.value))} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>{saving ? "Activating…" : "Activate subscription"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
