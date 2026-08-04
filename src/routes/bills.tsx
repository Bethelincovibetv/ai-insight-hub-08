// Bill & Utility Reminders — track upcoming bills, mark paid, auto-roll to next cycle.
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BellRing, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { useCurrency } from "@/lib/currency";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/bills")({
  head: () => ({
    meta: [
      { title: "Bill Reminders — Track Sales AI" },
      { name: "description", content: "Never miss rent, electricity, data or subscription bills again." },
      { property: "og:title", content: "Bill Reminders — Track Sales AI" },
      { property: "og:description", content: "Track every bill due date and mark them paid in one tap." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <AppShell>
      <Bills />
    </AppShell>
  ),
});

interface Bill {
  id: string;
  name: string;
  amount: number;
  category: string | null;
  due_date: string;
  repeat_interval: string;
  active: boolean;
  last_paid_at: string | null;
}

const INTERVALS = ["weekly", "monthly", "quarterly", "yearly", "once"] as const;

function nextDue(due: string, interval: string) {
  const d = new Date(due + "T00:00:00");
  if (interval === "weekly") d.setDate(d.getDate() + 7);
  else if (interval === "monthly") d.setMonth(d.getMonth() + 1);
  else if (interval === "quarterly") d.setMonth(d.getMonth() + 3);
  else if (interval === "yearly") d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

function Bills() {
  const { user } = useAuth();
  const { effectiveOwnerId } = useAccess();
  const ownerId = effectiveOwnerId ?? user?.id ?? "";
  const { format } = useCurrency();
  const [bills, setBills] = useState<Bill[]>([]);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState("");
  const [interval, setInterval] = useState<string>("monthly");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!ownerId) return;
    setLoading(true);
    const { data } = await supabase
      .from("bill_reminders")
      .select("id, name, amount, category, due_date, repeat_interval, active, last_paid_at")
      .eq("user_id", ownerId)
      .order("due_date");
    setBills((data ?? []) as Bill[]);
    setLoading(false);
  }, [ownerId]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const in7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const overdue = bills.filter((b) => b.active && b.due_date < today);
    const soon = bills.filter((b) => b.active && b.due_date >= today && b.due_date <= in7);
    const total = bills.filter((b) => b.active).reduce((s, b) => s + Number(b.amount ?? 0), 0);
    return { overdue, soon, total, today, in7 };
  }, [bills]);

  const add = async () => {
    const value = Number(amount);
    if (!name.trim()) return toast.error("Enter the bill name");
    if (!due) return toast.error("Pick a due date");
    if (!Number.isFinite(value) || value < 0) return toast.error("Enter a valid amount");
    const { error } = await supabase.from("bill_reminders").insert({
      user_id: ownerId,
      name: name.trim(),
      amount: value,
      due_date: due,
      repeat_interval: interval,
    });
    if (error) return toast.error(error.message);
    toast.success("Reminder added");
    setName("");
    setAmount("");
    setDue("");
    load();
  };

  const markPaid = async (b: Bill) => {
    const patch =
      b.repeat_interval === "once"
        ? { active: false, last_paid_at: new Date().toISOString() }
        : { due_date: nextDue(b.due_date, b.repeat_interval), last_paid_at: new Date().toISOString() };
    const { error } = await supabase.from("bill_reminders").update(patch).eq("id", b.id);
    if (error) return toast.error(error.message);
    toast.success(`${b.name} marked as paid`);
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("bill_reminders").delete().eq("id", id);
    if (error) return toast.error(error.message);
    setBills((bs) => bs.filter((b) => b.id !== id));
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <BellRing className="h-6 w-6" /> Bill & Utility Reminders
        </h1>
        <p className="text-sm text-muted-foreground">Keep every recurring bill in view so nothing catches you off guard.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs uppercase text-muted-foreground">Overdue</p>
          <p className="mt-1 text-xl font-bold text-destructive">{summary.overdue.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-muted-foreground">Due in 7 days</p>
          <p className="mt-1 text-xl font-bold">{summary.soon.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-muted-foreground">Total tracked</p>
          <p className="mt-1 text-xl font-bold">{format(summary.total)}</p>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add a bill</CardTitle>
          <CardDescription>Rent, electricity, data, school fees, subscriptions…</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <Label className="text-xs">Bill name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Electricity" />
            </div>
            <div>
              <Label className="text-xs">Amount</Label>
              <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Due date</Label>
              <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Repeats</Label>
              <Select value={interval} onValueChange={setInterval}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INTERVALS.map((i) => (
                    <SelectItem key={i} value={i}>
                      {i}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button className="mt-3" onClick={add}>
            <Plus className="mr-1 h-4 w-4" /> Add reminder
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Upcoming bills</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : bills.length === 0 ? (
            <p className="text-sm text-muted-foreground">No bills tracked yet.</p>
          ) : (
            bills.map((b) => {
              const state = !b.active ? "done" : b.due_date < summary.today ? "overdue" : b.due_date <= summary.in7 ? "soon" : "later";
              return (
                <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{b.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Due {b.due_date} • {b.repeat_interval} • {format(Number(b.amount ?? 0))}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={state === "overdue" ? "destructive" : state === "soon" ? "default" : "secondary"}>
                      {state === "done" ? "settled" : state}
                    </Badge>
                    {b.active && (
                      <Button size="sm" variant="outline" onClick={() => markPaid(b)}>
                        <CheckCircle2 className="mr-1 h-4 w-4" /> Paid
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => remove(b.id)} aria-label={`Delete ${b.name}`}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
