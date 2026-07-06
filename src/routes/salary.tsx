// Salary Earner Dashboard template — for users whose "industry" is salary
// earner / employee. Tracks monthly paychecks, deductions, take-home, savings
// goal progress, budget categories, and YTD earnings. Data is persisted per
// user in browser localStorage so this works as a self-contained template.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Briefcase, PiggyBank, Wallet, TrendingUp, Plus, Trash2, Target } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/lib/currency";
import { toast } from "sonner";

export const Route = createFileRoute("/salary")({
  component: () => <AppShell><SalaryDashboard /></AppShell>,
});

type Paycheck = {
  id: string;
  month: string;      // yyyy-mm
  gross: number;
  tax: number;
  pension: number;
  other: number;
  savings: number;
  notes?: string;
};

type SalaryState = {
  paychecks: Paycheck[];
  savingsGoal: number;
  employer: string;
};

const empty: SalaryState = { paychecks: [], savingsGoal: 0, employer: "" };

function keyFor(uid?: string) { return `salary-dashboard:${uid ?? "anon"}`; }

function SalaryDashboard() {
  const { user } = useAuth();
  const { format } = useCurrency();
  const [state, setState] = useState<SalaryState>(empty);
  const [draft, setDraft] = useState<Paycheck>(newDraft());

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(keyFor(user?.id));
      if (raw) setState({ ...empty, ...(JSON.parse(raw) as SalaryState) });
      else setState(empty);
    } catch { /* ignore */ }
  }, [user?.id]);

  const save = (next: SalaryState) => {
    setState(next);
    try { window.localStorage.setItem(keyFor(user?.id), JSON.stringify(next)); } catch { /* ignore */ }
  };

  const totals = useMemo(() => {
    const now = new Date();
    const yyyy = String(now.getFullYear());
    let ytdGross = 0, ytdNet = 0, ytdSavings = 0, ytdDeductions = 0;
    let last: Paycheck | undefined;
    for (const p of state.paychecks) {
      const net = p.gross - p.tax - p.pension - p.other - p.savings;
      if (p.month.startsWith(yyyy)) {
        ytdGross += p.gross;
        ytdNet += net;
        ytdSavings += p.savings;
        ytdDeductions += p.tax + p.pension + p.other;
      }
      if (!last || p.month > last.month) last = p;
    }
    const avgNet = state.paychecks.length
      ? state.paychecks.reduce((s, p) => s + (p.gross - p.tax - p.pension - p.other - p.savings), 0) / state.paychecks.length
      : 0;
    return { ytdGross, ytdNet, ytdSavings, ytdDeductions, avgNet, last };
  }, [state.paychecks]);

  const addPaycheck = () => {
    if (!draft.month || draft.gross <= 0) return toast.error("Enter month and gross amount");
    if (state.paychecks.some((p) => p.month === draft.month))
      return toast.error("You already logged this month");
    save({ ...state, paychecks: [...state.paychecks, { ...draft, id: crypto.randomUUID() }].sort((a, b) => a.month.localeCompare(b.month)) });
    setDraft(newDraft());
    toast.success("Paycheck added");
  };

  const remove = (id: string) => save({ ...state, paychecks: state.paychecks.filter((p) => p.id !== id) });

  const savingsPct = state.savingsGoal > 0 ? Math.min(100, (totals.ytdSavings / state.savingsGoal) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Briefcase className="h-6 w-6" /> Salary Earner Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">Track your monthly paychecks, deductions, take-home and savings goal.</p>
        </div>
        <div className="w-56">
          <Label className="text-xs">Employer</Label>
          <Input
            value={state.employer}
            onChange={(e) => save({ ...state, employer: e.target.value })}
            placeholder="e.g. Acme Ltd"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={<Wallet className="h-4 w-4" />} label="YTD gross" value={format(totals.ytdGross)} />
        <StatCard icon={<TrendingUp className="h-4 w-4" />} label="YTD take-home" value={format(totals.ytdNet)} />
        <StatCard icon={<PiggyBank className="h-4 w-4" />} label="YTD saved" value={format(totals.ytdSavings)} />
        <StatCard icon={<Wallet className="h-4 w-4" />} label="YTD deductions" value={format(totals.ytdDeductions)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold"><Target className="h-4 w-4" /> Savings goal (this year)</div>
          <Input
            type="number"
            min={0}
            value={state.savingsGoal || ""}
            onChange={(e) => save({ ...state, savingsGoal: Number(e.target.value) || 0 })}
            placeholder="e.g. 500000"
          />
          <Progress value={savingsPct} />
          <p className="text-xs text-muted-foreground">
            {format(totals.ytdSavings)} of {format(state.savingsGoal)} • {savingsPct.toFixed(0)}%
          </p>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="text-sm font-semibold">Latest paycheck</div>
          {totals.last ? (
            <div className="space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Month</span><span>{totals.last.month}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Gross</span><span>{format(totals.last.gross)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span>-{format(totals.last.tax)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Pension</span><span>-{format(totals.last.pension)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Other</span><span>-{format(totals.last.other)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Savings</span><span>-{format(totals.last.savings)}</span></div>
              <div className="flex justify-between border-t pt-1 font-semibold">
                <span>Take-home</span>
                <span>{format(totals.last.gross - totals.last.tax - totals.last.pension - totals.last.other - totals.last.savings)}</span>
              </div>
              <p className="text-xs text-muted-foreground">Average take-home: {format(totals.avgNet)}</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No paychecks logged yet. Add one below to get started.</p>
          )}
        </Card>
      </div>

      <Card className="p-4 space-y-3">
        <div className="text-sm font-semibold">Log a paycheck</div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div><Label className="text-xs">Month</Label><Input type="month" value={draft.month} onChange={(e) => setDraft({ ...draft, month: e.target.value })} /></div>
          <NumField label="Gross" value={draft.gross} onChange={(v) => setDraft({ ...draft, gross: v })} />
          <NumField label="Tax" value={draft.tax} onChange={(v) => setDraft({ ...draft, tax: v })} />
          <NumField label="Pension" value={draft.pension} onChange={(v) => setDraft({ ...draft, pension: v })} />
          <NumField label="Other" value={draft.other} onChange={(v) => setDraft({ ...draft, other: v })} />
          <NumField label="Savings" value={draft.savings} onChange={(v) => setDraft({ ...draft, savings: v })} />
        </div>
        <div className="flex justify-end">
          <Button onClick={addPaycheck}><Plus className="mr-1 h-4 w-4" /> Add paycheck</Button>
        </div>
      </Card>

      <Card className="p-4">
        <div className="mb-2 text-sm font-semibold">Paycheck history</div>
        {state.paychecks.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing here yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2">Month</th><th>Gross</th><th>Tax</th><th>Pension</th><th>Other</th><th>Savings</th><th>Take-home</th><th></th>
                </tr>
              </thead>
              <tbody>
                {[...state.paychecks].reverse().map((p) => (
                  <tr key={p.id} className="border-t">
                    <td className="py-2">{p.month}</td>
                    <td>{format(p.gross)}</td>
                    <td>{format(p.tax)}</td>
                    <td>{format(p.pension)}</td>
                    <td>{format(p.other)}</td>
                    <td>{format(p.savings)}</td>
                    <td className="font-semibold">{format(p.gross - p.tax - p.pension - p.other - p.savings)}</td>
                    <td className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => remove(p.id)}><Trash2 className="h-4 w-4" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-xs uppercase text-muted-foreground">{icon} {label}</div>
      <p className="mt-1 text-xl font-bold">{value}</p>
    </Card>
  );
}

function NumField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input type="number" min={0} value={value || ""} onChange={(e) => onChange(Number(e.target.value) || 0)} />
    </div>
  );
}

function newDraft(): Paycheck {
  const d = new Date();
  const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return { id: "", month: m, gross: 0, tax: 0, pension: 0, other: 0, savings: 0 };
}
