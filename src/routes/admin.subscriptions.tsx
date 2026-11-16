import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { CreditCard, CheckCircle2, XCircle } from "lucide-react";
import { format as formatDate } from "date-fns";
import { PLANS, planByKey, planMonths, planPrice, type PriceSettings } from "@/lib/plans";

export const Route = createFileRoute("/admin/subscriptions")({ component: AdminSubs });

interface Claim { id: string; user_id: string; reference: string | null; amount_paid: number | null; currency: string; payer_name: string | null; note: string | null; status: string; created_at: string; requested_plan: string | null; proof_url: string | null; biz?: string }

interface Sub { user_id: string; status: string; active_until: string | null; biz?: string }
type Settings = { id?: string; bank_name: string | null; account_number: string | null; account_name: string | null; amount_ngn: number; amount_usd: number; instructions: string | null } & PriceSettings

function AdminSubs() {
  const { user } = useAuth();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [settings, setSettings] = useState<Settings>({ bank_name: "", account_number: "", account_name: "", amount_ngn: 1500, amount_usd: 1, instructions: "" });
  const [savingSettings, setSavingSettings] = useState(false);

  const load = async () => {
    const [{ data: cs }, { data: ss }, { data: ps }, { data: profiles }] = await Promise.all([
      supabase.from("payment_claims").select("*").order("created_at", { ascending: false }),
      supabase.from("subscriptions").select("user_id, status, active_until").order("active_until", { ascending: false, nullsFirst: false }),
      supabase.from("payment_settings").select("*").limit(1).maybeSingle(),
      supabase.from("profiles").select("id, business_name, full_name"),
    ]);
    const map = new Map((profiles ?? []).map((p) => [p.id, p.business_name ?? p.full_name ?? "—"]));
    setClaims((cs ?? []).map((c) => ({ ...c, biz: map.get(c.user_id) ?? "—" })) as Claim[]);
    setSubs((ss ?? []).map((s) => ({ ...s, biz: map.get(s.user_id) ?? "—" })) as Sub[]);
    if (ps) setSettings(ps as Settings);
  };
  useEffect(() => { load(); }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    const payload = { ...settings, updated_by: user?.id, updated_at: new Date().toISOString() };
    const { error } = settings.id
      ? await supabase.from("payment_settings").update(payload).eq("id", settings.id)
      : await supabase.from("payment_settings").insert(payload).select().single();
    setSavingSettings(false);
    if (error) toast.error(error.message);
    else { toast.success("Payment settings saved"); load(); }
  };

  const promptMonths = (defaultVal = 1) => {
    const raw = window.prompt("How many months to activate?", String(defaultVal));
    if (raw === null) return null;
    const n = Math.max(1, Math.floor(Number(raw)));
    if (!Number.isFinite(n) || n < 1) { toast.error("Enter a valid number of months"); return null; }
    return n;
  };

  const approveClaim = async (c: Claim) => {
    if (!user) return;
    // Activate exactly the plan the user selected — no manual plan choice needed.
    const planKey = c.requested_plan ?? "monthly";
    const months = planMonths(planKey);
    const now = new Date();
    const { data: existing } = await supabase.from("subscriptions").select("id, active_until").eq("user_id", c.user_id).maybeSingle();
    const base = existing?.active_until && new Date(existing.active_until) > now ? new Date(existing.active_until) : now;
    const newUntil = new Date(base); newUntil.setMonth(newUntil.getMonth() + months);
    const subPayload = { user_id: c.user_id, status: "active", active_until: newUntil.toISOString(), activated_by: user.id, activated_at: now.toISOString(), plan: planKey, amount_usd: planPrice(settings, planKey, "usd") };
    const { error: subErr } = existing
      ? await supabase.from("subscriptions").update(subPayload).eq("user_id", c.user_id)
      : await supabase.from("subscriptions").insert(subPayload);
    if (subErr) { toast.error(subErr.message); return; }
    const { error: clErr } = await supabase.from("payment_claims").update({ status: "approved", reviewed_by: user.id, reviewed_at: now.toISOString() }).eq("id", c.id);
    if (clErr) toast.error(clErr.message);
    else { toast.success(`${planByKey(planKey).name} plan activated (${months} month(s))`); load(); }
  };


  const rejectClaim = async (c: Claim) => {
    if (!user) return;
    const { error } = await supabase.from("payment_claims").update({ status: "rejected", reviewed_by: user.id, reviewed_at: new Date().toISOString() }).eq("id", c.id);
    if (error) toast.error(error.message);
    else { toast.success("Claim rejected"); load(); }
  };

  const manualActivate = async (userId: string) => {
    if (!user) return;
    const months = promptMonths(1); if (!months) return;
    const now = new Date();
    const { data: existing } = await supabase.from("subscriptions").select("id, active_until").eq("user_id", userId).maybeSingle();
    const base = existing?.active_until && new Date(existing.active_until) > now ? new Date(existing.active_until) : now;
    const until = new Date(base); until.setMonth(until.getMonth() + months);
    const payload = { user_id: userId, status: "active", active_until: until.toISOString(), activated_by: user.id, activated_at: now.toISOString(), plan: "monthly", amount_usd: 1 };
    const { error } = existing
      ? await supabase.from("subscriptions").update(payload).eq("user_id", userId)
      : await supabase.from("subscriptions").insert(payload);
    if (error) toast.error(error.message); else { toast.success(`Activated for ${months} month(s)`); load(); }
  };

  const deactivate = async (userId: string) => {
    const { error } = await supabase.from("subscriptions").update({ status: "inactive" }).eq("user_id", userId);
    if (error) toast.error(error.message); else { toast.success("Deactivated"); load(); }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><CreditCard className="h-6 w-6" /> Subscriptions</h1>
          <p className="text-sm text-muted-foreground">Manage payment account, review claims and activate subscriptions.</p>
        </div>

        <Tabs defaultValue="claims">
          <TabsList>
            <TabsTrigger value="claims">Pending claims ({claims.filter((c) => c.status === "pending").length})</TabsTrigger>
            <TabsTrigger value="active">Subscriptions</TabsTrigger>
            <TabsTrigger value="plans">Plans & prices</TabsTrigger>
            <TabsTrigger value="settings">Bank settings</TabsTrigger>
          </TabsList>

          <TabsContent value="claims">
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Business</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Proof</TableHead>
                      <TableHead>Payer</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {claims.length === 0 ? (
                      <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">No claims.</TableCell></TableRow>
                    ) : claims.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.biz}</TableCell>
                        <TableCell>{c.reference ?? "—"}</TableCell>
                        <TableCell>{planByKey(c.requested_plan).name}</TableCell>
                        <TableCell>{c.currency} {Number(c.amount_paid ?? 0).toLocaleString()}</TableCell>
                        <TableCell>
                          {c.proof_url ? (
                            <a href={c.proof_url} target="_blank" rel="noreferrer" className="text-primary underline">View</a>
                          ) : "—"}
                        </TableCell>
                        <TableCell>{c.payer_name ?? "—"}</TableCell>

                        <TableCell>{formatDate(new Date(c.created_at), "PP p")}</TableCell>
                        <TableCell><Badge variant={c.status === "approved" ? "default" : c.status === "rejected" ? "destructive" : "secondary"}>{c.status}</Badge></TableCell>
                        <TableCell className="text-right">
                          {c.status === "pending" && (
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="default" onClick={() => approveClaim(c)}><CheckCircle2 className="mr-1 h-4 w-4" /> Activate</Button>
                              <Button size="sm" variant="ghost" onClick={() => rejectClaim(c)}><XCircle className="mr-1 h-4 w-4" /> Reject</Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="active">
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Business</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Active until</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {subs.length === 0 ? (
                      <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">No subscriptions.</TableCell></TableRow>
                    ) : subs.map((s) => (
                      <TableRow key={s.user_id}>
                        <TableCell className="font-medium">{s.biz}</TableCell>
                        <TableCell><Badge variant={s.status === "active" ? "default" : "secondary"}>{s.status}</Badge></TableCell>
                        <TableCell>{s.active_until ? formatDate(new Date(s.active_until), "PP") : "—"}</TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="outline" onClick={() => manualActivate(s.user_id)}>Activate / Extend</Button>
                          <Button size="sm" variant="ghost" onClick={() => deactivate(s.user_id)}>Deactivate</Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="plans">
            <Card>
              <CardHeader><CardTitle>Plan prices</CardTitle><CardDescription>Set the monthly rate, then optionally set a special price per plan. Leave a plan blank to use monthly rate × months. Prices update everywhere instantly.</CardDescription></CardHeader>
              <CardContent>
                <form onSubmit={saveSettings} className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1"><Label>Monthly rate (NGN)</Label><Input type="number" step="0.01" value={settings.amount_ngn} onChange={(e) => setSettings({ ...settings, amount_ngn: Number(e.target.value) })} /></div>
                    <div className="space-y-1"><Label>Monthly rate (USD)</Label><Input type="number" step="0.01" value={settings.amount_usd} onChange={(e) => setSettings({ ...settings, amount_usd: Number(e.target.value) })} /></div>
                  </div>
                  <div className="grid gap-3 md:grid-cols-3">
                    {PLANS.map((p) => {
                      const nk = `price_${p.key}_ngn` as keyof PriceSettings;
                      const uk = `price_${p.key}_usd` as keyof PriceSettings;
                      const val = (k: keyof PriceSettings) => (settings[k] ?? "") as number | "";
                      const set = (k: keyof PriceSettings, v: string) => setSettings({ ...settings, [k]: v === "" ? null : Number(v) });
                      return (
                        <div key={p.key} className="space-y-2 rounded-lg border p-3">
                          <p className="font-semibold">{p.name} <span className="text-xs font-normal text-muted-foreground">({p.months} month{p.months > 1 ? "s" : ""})</span></p>
                          <div className="space-y-1"><Label>Price (NGN)</Label><Input type="number" step="0.01" placeholder={String(Number(settings.amount_ngn) * p.months)} value={val(nk)} onChange={(e) => set(nk, e.target.value)} /></div>
                          <div className="space-y-1"><Label>Price (USD)</Label><Input type="number" step="0.01" placeholder={String(Number(settings.amount_usd) * p.months)} value={val(uk)} onChange={(e) => set(uk, e.target.value)} /></div>
                          <p className="text-sm text-muted-foreground">Users pay: <span className="font-semibold text-foreground">₦{Math.round(planPrice(settings, p.key, "ngn")).toLocaleString()}</span> / ${planPrice(settings, p.key, "usd")}</p>
                        </div>
                      );
                    })}
                  </div>
                  <Button type="submit" disabled={savingSettings}>{savingSettings ? "Saving…" : "Save prices"}</Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="settings">
            <Card>
              <CardHeader><CardTitle>Payment account</CardTitle><CardDescription>Shown to all users on the subscription page.</CardDescription></CardHeader>
              <CardContent>
                <form onSubmit={saveSettings} className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1"><Label>Bank name</Label><Input value={settings.bank_name ?? ""} onChange={(e) => setSettings({ ...settings, bank_name: e.target.value })} /></div>
                  <div className="space-y-1"><Label>Account number</Label><Input value={settings.account_number ?? ""} onChange={(e) => setSettings({ ...settings, account_number: e.target.value })} /></div>
                  <div className="space-y-1 sm:col-span-2"><Label>Account name</Label><Input value={settings.account_name ?? ""} onChange={(e) => setSettings({ ...settings, account_name: e.target.value })} /></div>
                  <div className="space-y-1"><Label>Amount (NGN)</Label><Input type="number" step="0.01" value={settings.amount_ngn} onChange={(e) => setSettings({ ...settings, amount_ngn: Number(e.target.value) })} /></div>
                  <div className="space-y-1"><Label>Amount (USD)</Label><Input type="number" step="0.01" value={settings.amount_usd} onChange={(e) => setSettings({ ...settings, amount_usd: Number(e.target.value) })} /></div>
                  <div className="space-y-1 sm:col-span-2"><Label>Instructions</Label><Textarea rows={2} value={settings.instructions ?? ""} onChange={(e) => setSettings({ ...settings, instructions: e.target.value })} /></div>
                  <div className="sm:col-span-2"><Button type="submit" disabled={savingSettings}>{savingSettings ? "Saving…" : "Save settings"}</Button></div>
                </form>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </AdminShell>
  );
}
