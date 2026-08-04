// Budget Planner — monthly spending limits per category, compared against real
// expenses, plus a personal cash-flow summary and financial health score.
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PiggyBank, Plus, Trash2, Wallet, TrendingUp, HeartPulse } from "lucide-react";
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
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/budget")({
  head: () => ({
    meta: [
      { title: "Budget Planner — Track Sales AI" },
      { name: "description", content: "Set monthly spending limits per category and track how much of your budget is left." },
      { property: "og:title", content: "Budget Planner — Track Sales AI" },
      { property: "og:description", content: "Plan your month, track spending against limits and see your financial health score." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <AppShell>
      <BudgetPlanner />
    </AppShell>
  ),
});

interface BudgetRow {
  id: string;
  month: string;
  category: string;
  limit_amount: number;
}

const DEFAULT_CATEGORIES = ["Rent", "Food", "Transport", "Utilities", "Data & Airtime", "Savings", "Family", "Other"];

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function BudgetPlanner() {
  const { user } = useAuth();
  const { effectiveOwnerId } = useAccess();
  const ownerId = effectiveOwnerId ?? user?.id ?? "";
  const { format } = useCurrency();
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState<BudgetRow[]>([]);
  const [spend, setSpend] = useState<Record<string, number>>({});
  const [income, setIncome] = useState(0);
  const [savedTotal, setSavedTotal] = useState(0);
  const [category, setCategory] = useState("");
  const [limit, setLimit] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!ownerId) return;
    setLoading(true);
    const start = `${month}-01T00:00:00.000Z`;
    const [y, m] = month.split("-").map(Number);
    const end = new Date(Date.UTC(y!, m!, 1)).toISOString();
    const [{ data: budgets }, { data: expenses }, { data: sales }, { data: goals }] = await Promise.all([
      supabase.from("budgets").select("id, month, category, limit_amount").eq("user_id", ownerId).eq("month", month).order("category"),
      supabase.from("expenses").select("category, amount").eq("user_id", ownerId).gte("spent_at", start).lt("spent_at", end),
      supabase.from("sales").select("total").eq("user_id", ownerId).gte("sold_at", start).lt("sold_at", end),
      supabase.from("savings_goals").select("saved_amount").eq("user_id", ownerId),
    ]);
    const byCat: Record<string, number> = {};
    for (const e of expenses ?? []) {
      const key = (e.category ?? "Other").trim() || "Other";
      byCat[key] = (byCat[key] ?? 0) + Number(e.amount ?? 0);
    }
    setRows((budgets ?? []) as BudgetRow[]);
    setSpend(byCat);
    setIncome((sales ?? []).reduce((s, r) => s + Number(r.total ?? 0), 0));
    setSavedTotal((goals ?? []).reduce((s, r) => s + Number(r.saved_amount ?? 0), 0));
    setLoading(false);
  }, [ownerId, month]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = useMemo(() => {
    const planned = rows.reduce((s, r) => s + Number(r.limit_amount ?? 0), 0);
    const spent = Object.values(spend).reduce((s, n) => s + n, 0);
    const net = income - spent;
    const savingsRate = income > 0 ? Math.max(0, (net / income) * 100) : 0;
    const budgetDiscipline = planned > 0 ? Math.max(0, 100 - Math.max(0, ((spent - planned) / planned) * 100)) : spent === 0 ? 100 : 50;
    const goalProgress = savedTotal > 0 ? 100 : 40;
    const score = Math.round(Math.min(100, savingsRate * 0.5 + budgetDiscipline * 0.35 + goalProgress * 0.15));
    return { planned, spent, net, score };
  }, [rows, spend, income, savedTotal]);

  const addBudget = async () => {
    const cat = category.trim();
    const amount = Number(limit);
    if (!cat) return toast.error("Choose or type a category");
    if (!Number.isFinite(amount) || amount <= 0) return toast.error("Enter a valid limit");
    const { error } = await supabase
      .from("budgets")
      .upsert({ user_id: ownerId, month, category: cat, limit_amount: amount }, { onConflict: "user_id,month,category" });
    if (error) return toast.error(error.message);
    toast.success("Budget saved");
    setCategory("");
    setLimit("");
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("budgets").delete().eq("id", id);
    if (error) return toast.error(error.message);
    setRows((r) => r.filter((x) => x.id !== id));
  };

  const health =
    totals.score >= 75 ? { label: "Healthy", tone: "default" as const } : totals.score >= 50 ? { label: "Fair", tone: "secondary" as const } : { label: "Needs attention", tone: "destructive" as const };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <PiggyBank className="h-6 w-6" /> Budget Planner
          </h1>
          <p className="text-sm text-muted-foreground">Set a limit per category and watch your spending against it.</p>
        </div>
        <div className="w-44">
          <Label className="text-xs">Month</Label>
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value || currentMonth())} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<Wallet className="h-4 w-4" />} label="Income this month" value={format(income)} />
        <Stat icon={<TrendingUp className="h-4 w-4" />} label="Spent" value={format(totals.spent)} />
        <Stat icon={<PiggyBank className="h-4 w-4" />} label="Planned budget" value={format(totals.planned)} />
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs uppercase text-muted-foreground">
            <HeartPulse className="h-4 w-4" /> Financial health
          </div>
          <div className="mt-1 flex items-center gap-2">
            <p className="text-xl font-bold tabular-nums">{totals.score}</p>
            <Badge variant={health.tone}>{health.label}</Badge>
          </div>
          <Progress value={totals.score} className="mt-2" />
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add or update a limit</CardTitle>
          <CardDescription>Pick a suggested category or type your own.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {DEFAULT_CATEGORIES.map((c) => (
              <Button key={c} type="button" size="sm" variant={category === c ? "default" : "outline"} onClick={() => setCategory(c)}>
                {c}
              </Button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
            <Input placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} />
            <Input type="number" min={0} placeholder="Monthly limit" value={limit} onChange={(e) => setLimit(e.target.value)} />
            <Button onClick={addBudget}>
              <Plus className="mr-1 h-4 w-4" /> Save
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">This month's budget</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No limits set for {month} yet.</p>
          ) : (
            rows.map((r) => {
              const used = spend[r.category] ?? 0;
              const pct = r.limit_amount > 0 ? Math.min(100, (used / Number(r.limit_amount)) * 100) : 0;
              const over = used > Number(r.limit_amount);
              return (
                <div key={r.id} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{r.category}</span>
                    <div className="flex items-center gap-2">
                      <span className={over ? "text-sm font-semibold text-destructive" : "text-sm"}>
                        {format(used)} / {format(Number(r.limit_amount))}
                      </span>
                      <Button variant="ghost" size="icon" onClick={() => remove(r.id)} aria-label={`Delete ${r.category} budget`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <Progress value={pct} className="mt-2" />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {over ? `Over budget by ${format(used - Number(r.limit_amount))}` : `${format(Number(r.limit_amount) - used)} left`}
                  </p>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-xs uppercase text-muted-foreground">
        {icon} {label}
      </div>
      <p className="mt-1 text-xl font-bold">{value}</p>
    </Card>
  );
}
