// Recurring Expenses — repeating costs (subscriptions, rent, salaries) that can be
// posted into the existing expenses ledger with one tap.
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Plus, Trash2, Receipt } from "lucide-react";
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

export const Route = createFileRoute("/recurring")({
  head: () => ({
    meta: [
      { title: "Recurring Expenses — Track Sales AI" },
      { name: "description", content: "Manage repeating costs and post them to your expense ledger in one tap." },
      { property: "og:title", content: "Recurring Expenses — Track Sales AI" },
      { property: "og:description", content: "Rent, subscriptions, salaries — track every repeating cost." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <AppShell>
      <Recurring />
    </AppShell>
  ),
});

interface Rec {
  id: string;
  title: string;
  amount: number;
  category: string | null;
  repeat_interval: string;
  next_due_at: string;
  active: boolean;
}

const INTERVALS = ["weekly", "monthly", "quarterly", "yearly"] as const;

function advance(date: string, interval: string) {
  const d = new Date(date + "T00:00:00");
  if (interval === "weekly") d.setDate(d.getDate() + 7);
  else if (interval === "quarterly") d.setMonth(d.getMonth() + 3);
  else if (interval === "yearly") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function Recurring() {
  const { user } = useAuth();
  const { effectiveOwnerId } = useAccess();
  const ownerId = effectiveOwnerId ?? user?.id ?? "";
  const { format } = useCurrency();
  const [items, setItems] = useState<Rec[]>([]);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [next, setNext] = useState("");
  const [interval, setInterval] = useState<string>("monthly");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!ownerId) return;
    setLoading(true);
    const { data } = await supabase
      .from("recurring_expenses")
      .select("id, title, amount, category, repeat_interval, next_due_at, active")
      .eq("user_id", ownerId)
      .order("next_due_at");
    setItems((data ?? []) as Rec[]);
    setLoading(false);
  }, [ownerId]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    const value = Number(amount);
    if (!title.trim()) return toast.error("Enter a title");
    if (!next) return toast.error("Pick the next due date");
    if (!Number.isFinite(value) || value <= 0) return toast.error("Enter a valid amount");
    const { error } = await supabase.from("recurring_expenses").insert({
      user_id: ownerId,
      title: title.trim(),
      amount: value,
      category: category.trim() || null,
      repeat_interval: interval,
      next_due_at: next,
    });
    if (error) return toast.error(error.message);
    toast.success("Recurring expense added");
    setTitle("");
    setAmount("");
    setCategory("");
    setNext("");
    load();
  };

  /** Posts the cost into the shared expenses table (no duplicate ledger) and rolls the due date. */
  const post = async (r: Rec) => {
    const { error } = await supabase.from("expenses").insert({
      user_id: ownerId,
      title: r.title,
      amount: Number(r.amount),
      category: r.category,
      notes: "Auto-posted from recurring expenses",
      spent_at: new Date(r.next_due_at + "T00:00:00").toISOString(),
    });
    if (error) return toast.error(error.message);
    const { error: upErr } = await supabase
      .from("recurring_expenses")
      .update({ next_due_at: advance(r.next_due_at, r.repeat_interval) })
      .eq("id", r.id);
    if (upErr) return toast.error(upErr.message);
    toast.success("Posted to expenses");
    load();
  };

  const toggle = async (r: Rec) => {
    const { error } = await supabase.from("recurring_expenses").update({ active: !r.active }).eq("id", r.id);
    if (error) return toast.error(error.message);
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("recurring_expenses").delete().eq("id", id);
    if (error) return toast.error(error.message);
    setItems((xs) => xs.filter((x) => x.id !== id));
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <RefreshCw className="h-6 w-6" /> Recurring Expenses
        </h1>
        <p className="text-sm text-muted-foreground">Set it once. Post it to your expense ledger whenever it falls due.</p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add a recurring cost</CardTitle>
          <CardDescription>It posts into your existing Expenses records — no separate books.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <Label className="text-xs">Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Shop rent" />
            </div>
            <div>
              <Label className="text-xs">Amount</Label>
              <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Category</Label>
              <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Rent" />
            </div>
            <div>
              <Label className="text-xs">Next due</Label>
              <Input type="date" value={next} onChange={(e) => setNext(e.target.value)} />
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
            <Plus className="mr-1 h-4 w-4" /> Add
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Your recurring costs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing recurring yet.</p>
          ) : (
            items.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">
                    Next {r.next_due_at} • {r.repeat_interval} • {format(Number(r.amount ?? 0))}
                    {r.category ? ` • ${r.category}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={!r.active ? "secondary" : r.next_due_at <= today ? "destructive" : "default"}>
                    {!r.active ? "paused" : r.next_due_at <= today ? "due" : "scheduled"}
                  </Badge>
                  <Button size="sm" variant="outline" onClick={() => post(r)} disabled={!r.active}>
                    <Receipt className="mr-1 h-4 w-4" /> Post
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => toggle(r)}>
                    {r.active ? "Pause" : "Resume"}
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(r.id)} aria-label={`Delete ${r.title}`}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
