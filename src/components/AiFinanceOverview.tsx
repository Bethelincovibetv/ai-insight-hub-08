import { Link } from "@tanstack/react-router";
import {
  HeartPulse,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  Target,
  BellRing,
  Wallet,
  ArrowRight,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import { useCurrency } from "@/lib/currency";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { FinanceSnapshot } from "@/hooks/useFinanceSnapshot";

function StatCard({
  label,
  value,
  icon: Icon,
  grad,
  hint,
}: {
  label: string;
  value: string;
  icon: typeof Wallet;
  grad: string;
  hint?: string;
}) {
  return (
    <div className="group rounded-2xl border bg-card p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg">
      <div className="flex items-center gap-2">
        <span className={cn("nav-chip", grad)}>
          <Icon className="h-4 w-4" />
        </span>
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
      </div>
      <p className="mt-2 text-xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Premium AI-assistant home: financial cards, animated trend chart and progress rings. */
export function AiFinanceOverview({ snapshot }: { snapshot: FinanceSnapshot }) {
  const { format } = useCurrency();
  const s = snapshot;
  const health =
    s.score >= 75
      ? { label: "Healthy", tone: "default" as const }
      : s.score >= 50
        ? { label: "Fair", tone: "secondary" as const }
        : { label: "Needs attention", tone: "destructive" as const };
  const budgetSpent = s.budgets.reduce((a, b) => a + b.spent, 0);
  const budgetPct = s.plannedTotal > 0 ? Math.min(100, (budgetSpent / s.plannedTotal) * 100) : 0;
  const savingsPct = s.savingsTarget > 0 ? Math.min(100, (s.savedTotal / s.savingsTarget) * 100) : 0;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Monthly income" value={format(s.monthIncome)} icon={TrendingUp} grad="grad-3" hint={`${s.salesCount} sales this month`} />
        <StatCard label="Monthly spending" value={format(s.monthSpending)} icon={TrendingDown} grad="grad-8" />
        <StatCard label="Net / profit" value={format(s.monthProfit)} icon={Wallet} grad="grad-2" hint={s.monthProfit < 0 ? "Spending exceeds income" : "Positive cash flow"} />
        <StatCard label="Total saved" value={format(s.savedTotal)} icon={PiggyBank} grad="grad-5" hint={s.savingsTarget > 0 ? `${Math.round(savingsPct)}% of goals` : "No goals yet"} />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-2xl border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <HeartPulse className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Financial Health</h3>
            <Badge variant={health.tone} className="ml-auto">{health.label}</Badge>
          </div>
          <div className="mt-2 flex items-end gap-1">
            <p className="text-3xl font-bold tabular-nums">{s.score}</p>
            <span className="pb-1 text-xs text-muted-foreground">/100</span>
          </div>
          <Progress value={s.score} className="mt-2" />
          <div className="mt-3 space-y-2">
            <div>
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Budget used</span>
                <span className="tabular-nums">{format(budgetSpent)} / {format(s.plannedTotal)}</span>
              </div>
              <Progress value={budgetPct} className="mt-1 h-1.5" />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Savings progress</span>
                <span className="tabular-nums">{Math.round(savingsPct)}%</span>
              </div>
              <Progress value={savingsPct} className="mt-1 h-1.5" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-4 shadow-sm lg:col-span-2">
          <h3 className="text-sm font-semibold">Income vs spending · last 6 months</h3>
          <div className="mt-2 h-[168px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={s.trend} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="aiInc" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="aiExp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-destructive)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="var(--color-destructive)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeOpacity={0.15} vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                <Tooltip
                  formatter={(v: number) => format(Number(v))}
                  contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid var(--color-border)", background: "var(--color-card)" }}
                />
                <Area type="monotone" dataKey="income" stroke="var(--color-primary)" strokeWidth={2} fill="url(#aiInc)" animationDuration={900} />
                <Area type="monotone" dataKey="expense" stroke="var(--color-destructive)" strokeWidth={2} fill="url(#aiExp)" animationDuration={900} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Upcoming bills</h3>
            <Link to="/bills" className="ml-auto text-[11px] text-primary hover:underline">
              Manage
            </Link>
          </div>
          {s.bills.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">No bills due in the next 30 days.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {s.bills.slice(0, 4).map((b) => (
                <li key={`${b.name}-${b.due_date}`} className="flex items-center justify-between rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs">
                  <span className="truncate">{b.name}</span>
                  <span className="ml-2 shrink-0 tabular-nums">{format(b.amount)} · {b.due_date}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Savings goals</h3>
            <Link to="/savings" className="ml-auto text-[11px] text-primary hover:underline">
              Manage
            </Link>
          </div>
          {s.savings.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Ask the assistant: “Help me save 500,000 before December.”
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {s.savings.slice(0, 3).map((g) => {
                const pct = g.target_amount > 0 ? Math.min(100, (g.saved_amount / g.target_amount) * 100) : 0;
                return (
                  <li key={g.name}>
                    <div className="flex justify-between text-xs">
                      <span className="truncate">{g.name}</span>
                      <span className="tabular-nums text-muted-foreground">{Math.round(pct)}%</span>
                    </div>
                    <Progress value={pct} className="mt-1 h-1.5" />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <Link
        to="/budget"
        className="flex items-center justify-center gap-1 rounded-2xl border bg-card p-3 text-xs font-medium text-primary shadow-sm hover:bg-accent"
      >
        Open full Budget Planner <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
