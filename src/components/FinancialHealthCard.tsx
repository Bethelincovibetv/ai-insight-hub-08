import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { HeartPulse, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAccess } from "@/hooks/useAccess";
import { useCurrency } from "@/lib/currency";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/** Financial Health Score card — same formula as the Budget Planner page. */
export function FinancialHealthCard() {
  const { effectiveOwnerId: ownerId } = useAccess();
  const { format } = useCurrency();
  const [income, setIncome] = useState(0);
  const [spent, setSpent] = useState(0);
  const [planned, setPlanned] = useState(0);
  const [savedTotal, setSavedTotal] = useState(0);
  const month = new Date().toISOString().slice(0, 7);

  useEffect(() => {
    if (!ownerId) return;
    (async () => {
      const start = `${month}-01T00:00:00.000Z`;
      const [y, m] = month.split("-").map(Number);
      const end = new Date(Date.UTC(y!, m!, 1)).toISOString();
      const [{ data: budgets }, { data: expenses }, { data: sales }, { data: goals }] =
        await Promise.all([
          supabase
            .from("budgets")
            .select("limit_amount")
            .eq("user_id", ownerId)
            .eq("month", month),
          supabase
            .from("expenses")
            .select("amount")
            .eq("user_id", ownerId)
            .gte("spent_at", start)
            .lt("spent_at", end),
          supabase
            .from("sales")
            .select("total")
            .eq("user_id", ownerId)
            .gte("sold_at", start)
            .lt("sold_at", end),
          supabase.from("savings_goals").select("saved_amount").eq("user_id", ownerId),
        ]);
      setPlanned((budgets ?? []).reduce((s, r) => s + Number(r.limit_amount ?? 0), 0));
      setSpent((expenses ?? []).reduce((s, r) => s + Number(r.amount ?? 0), 0));
      setIncome((sales ?? []).reduce((s, r) => s + Number(r.total ?? 0), 0));
      setSavedTotal((goals ?? []).reduce((s, r) => s + Number(r.saved_amount ?? 0), 0));
    })();
  }, [ownerId, month]);

  const { score, net } = useMemo(() => {
    const netValue = income - spent;
    const savingsRate = income > 0 ? Math.max(0, (netValue / income) * 100) : 0;
    const budgetDiscipline =
      planned > 0
        ? Math.max(0, 100 - Math.max(0, ((spent - planned) / planned) * 100))
        : spent === 0
          ? 100
          : 50;
    const goalProgress = savedTotal > 0 ? 100 : 40;
    return {
      net: netValue,
      score: Math.round(
        Math.min(100, savingsRate * 0.5 + budgetDiscipline * 0.35 + goalProgress * 0.15),
      ),
    };
  }, [income, spent, planned, savedTotal]);

  const health =
    score >= 75
      ? { label: "Healthy", tone: "default" as const }
      : score >= 50
        ? { label: "Fair", tone: "secondary" as const }
        : { label: "Needs attention", tone: "destructive" as const };

  return (
    <div className="rounded-2xl border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <HeartPulse className="h-5 w-5 text-primary" />
        <h3 className="font-semibold">Financial Health Score</h3>
        <Badge variant={health.tone} className="ml-auto">
          {health.label}
        </Badge>
      </div>
      <div className="mt-3 flex items-end gap-2">
        <p className="text-3xl font-bold tabular-nums">{score}</p>
        <span className="pb-1 text-sm text-muted-foreground">/100</span>
      </div>
      <Progress value={score} className="mt-2" />
      <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg bg-muted/50 p-2">
          <p className="text-muted-foreground">Income</p>
          <p className="mt-0.5 font-semibold tabular-nums">{format(income)}</p>
        </div>
        <div className="rounded-lg bg-muted/50 p-2">
          <p className="text-muted-foreground">Spent</p>
          <p className="mt-0.5 font-semibold tabular-nums">{format(spent)}</p>
        </div>
        <div className="rounded-lg bg-muted/50 p-2">
          <p className="text-muted-foreground">Net</p>
          <p
            className={`mt-0.5 font-semibold tabular-nums ${net < 0 ? "text-destructive" : "text-success"}`}
          >
            {format(net)}
          </p>
        </div>
      </div>
      <Button asChild variant="ghost" size="sm" className="mt-3 px-0 text-primary">
        <Link to="/budget">
          Open Budget Planner <ArrowRight className="ml-1 h-4 w-4" />
        </Link>
      </Button>
    </div>
  );
}
