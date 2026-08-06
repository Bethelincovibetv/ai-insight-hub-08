import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface FinanceSnapshot {
  month: string;
  monthIncome: number;
  monthSpending: number;
  monthProfit: number;
  plannedTotal: number;
  savedTotal: number;
  savingsTarget: number;
  salesCount: number;
  score: number;
  budgets: { category: string; limit_amount: number; spent: number }[];
  savings: { name: string; target_amount: number; saved_amount: number; target_date: string | null }[];
  bills: { name: string; amount: number; due_date: string; repeat_interval: string }[];
  recurring: { title: string; amount: number; next_due_at: string; repeat_interval: string }[];
  trend: { label: string; income: number; expense: number }[];
}

const EMPTY: FinanceSnapshot = {
  month: new Date().toISOString().slice(0, 7),
  monthIncome: 0,
  monthSpending: 0,
  monthProfit: 0,
  plannedTotal: 0,
  savedTotal: 0,
  savingsTarget: 0,
  salesCount: 0,
  score: 0,
  budgets: [],
  savings: [],
  bills: [],
  recurring: [],
  trend: [],
};

function monthKey(d: Date) {
  return d.toISOString().slice(0, 7);
}

/** Aggregated personal + business finance snapshot, shared by the AI assistant dashboard and the AI context. */
export function useFinanceSnapshot(ownerId: string | null) {
  const [snapshot, setSnapshot] = useState<FinanceSnapshot>(EMPTY);
  const [loading, setLoading] = useState(true);
  const month = useMemo(() => monthKey(new Date()), []);

  const load = useCallback(async () => {
    if (!ownerId) return;
    setLoading(true);
    const now = new Date();
    const sixStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)).toISOString();
    const monthStart = `${month}-01T00:00:00.000Z`;
    const [y, m] = month.split("-").map(Number);
    const monthEnd = new Date(Date.UTC(y!, m!, 1)).toISOString();
    const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    const [budgetsRes, expRes, salesRes, goalsRes, billsRes, recRes] = await Promise.all([
      supabase.from("budgets").select("category,limit_amount").eq("user_id", ownerId).eq("month", month),
      supabase.from("expenses").select("amount,category,spent_at").eq("user_id", ownerId).gte("spent_at", sixStart),
      supabase.from("sales").select("total,sold_at").eq("user_id", ownerId).gte("sold_at", sixStart),
      supabase.from("savings_goals").select("name,target_amount,saved_amount,target_date").eq("user_id", ownerId),
      supabase
        .from("bill_reminders")
        .select("name,amount,due_date,repeat_interval")
        .eq("user_id", ownerId)
        .eq("active", true)
        .lte("due_date", in30)
        .order("due_date", { ascending: true }),
      supabase
        .from("recurring_expenses")
        .select("title,amount,next_due_at,repeat_interval")
        .eq("user_id", ownerId)
        .eq("active", true)
        .order("next_due_at", { ascending: true })
        .limit(10),
    ]);

    const expenses = expRes.data ?? [];
    const sales = salesRes.data ?? [];
    const budgets = budgetsRes.data ?? [];
    const goals = goalsRes.data ?? [];

    const inMonth = (iso?: string | null) => !!iso && iso >= monthStart && iso < monthEnd;
    const monthIncome = sales.filter((s) => inMonth(s.sold_at)).reduce((a, r) => a + Number(r.total ?? 0), 0);
    const salesCount = sales.filter((s) => inMonth(s.sold_at)).length;
    const monthSpending = expenses.filter((e) => inMonth(e.spent_at)).reduce((a, r) => a + Number(r.amount ?? 0), 0);
    const plannedTotal = budgets.reduce((a, r) => a + Number(r.limit_amount ?? 0), 0);
    const savedTotal = goals.reduce((a, r) => a + Number(r.saved_amount ?? 0), 0);
    const savingsTarget = goals.reduce((a, r) => a + Number(r.target_amount ?? 0), 0);

    const spentByCat = new Map<string, number>();
    for (const e of expenses) {
      if (!inMonth(e.spent_at)) continue;
      const key = (e.category ?? "Other").toLowerCase();
      spentByCat.set(key, (spentByCat.get(key) ?? 0) + Number(e.amount ?? 0));
    }

    const trend: FinanceSnapshot["trend"] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = monthKey(d);
      trend.push({
        label: d.toLocaleString("en", { month: "short" }),
        income: sales.filter((s) => (s.sold_at ?? "").startsWith(key)).reduce((a, r) => a + Number(r.total ?? 0), 0),
        expense: expenses.filter((e) => (e.spent_at ?? "").startsWith(key)).reduce((a, r) => a + Number(r.amount ?? 0), 0),
      });
    }

    const net = monthIncome - monthSpending;
    const savingsRate = monthIncome > 0 ? Math.max(0, (net / monthIncome) * 100) : 0;
    const budgetDiscipline =
      plannedTotal > 0
        ? Math.max(0, 100 - Math.max(0, ((monthSpending - plannedTotal) / plannedTotal) * 100))
        : monthSpending === 0
          ? 100
          : 50;
    const goalProgress = savedTotal > 0 ? 100 : 40;
    const score = Math.round(Math.min(100, savingsRate * 0.5 + budgetDiscipline * 0.35 + goalProgress * 0.15));

    setSnapshot({
      month,
      monthIncome,
      monthSpending,
      monthProfit: net,
      plannedTotal,
      savedTotal,
      savingsTarget,
      salesCount,
      score,
      budgets: budgets.map((b) => ({
        category: b.category,
        limit_amount: Number(b.limit_amount ?? 0),
        spent: spentByCat.get((b.category ?? "").toLowerCase()) ?? 0,
      })),
      savings: goals.map((g) => ({
        name: g.name,
        target_amount: Number(g.target_amount ?? 0),
        saved_amount: Number(g.saved_amount ?? 0),
        target_date: g.target_date ?? null,
      })),
      bills: (billsRes.data ?? []).map((b) => ({
        name: b.name,
        amount: Number(b.amount ?? 0),
        due_date: b.due_date,
        repeat_interval: b.repeat_interval,
      })),
      recurring: (recRes.data ?? []).map((r) => ({
        title: r.title,
        amount: Number(r.amount ?? 0),
        next_due_at: r.next_due_at,
        repeat_interval: r.repeat_interval,
      })),
      trend,
    });
    setLoading(false);
  }, [ownerId, month]);

  useEffect(() => {
    void load();
  }, [load]);

  return { snapshot, loading, reload: load };
}
