import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/lib/currency";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { Trophy, TrendingUp, DollarSign, Package } from "lucide-react";

export const Route = createFileRoute("/reports")({
  component: () => (
    <AppShell>
      <Reports />
    </AppShell>
  ),
});

const COLORS = ["#2563eb", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

function Reports() {
  const { user } = useAuth();
  const { format } = useCurrency();
  const [monthly, setMonthly] = useState<{ month: string; revenue: number; expenses: number }[]>([]);
  const [topProducts, setTopProducts] = useState<{ name: string; revenue: number; units: number }[]>([]);
  const [byCategory, setByCategory] = useState<{ name: string; value: number }[]>([]);
  const [totals, setTotals] = useState({ revenue: 0, expenses: 0, profit: 0, units: 0 });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [{ data: sales }, { data: expenses }, { data: products }] = await Promise.all([
        supabase.from("sales").select("total,quantity,sold_at,product_id"),
        supabase.from("expenses").select("amount,spent_at,category"),
        supabase.from("products").select("id,name,category"),
      ]);

      const productMap = new Map((products ?? []).map((p) => [p.id, p]));

      // Monthly aggregation (last 6 months)
      const months: Record<string, { revenue: number; expenses: number }> = {};
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = d.toLocaleDateString(undefined, { month: "short", year: "2-digit" });
        months[key] = { revenue: 0, expenses: 0 };
      }
      (sales ?? []).forEach((s) => {
        const d = new Date(s.sold_at);
        const key = d.toLocaleDateString(undefined, { month: "short", year: "2-digit" });
        if (months[key]) months[key].revenue += Number(s.total || 0);
      });
      (expenses ?? []).forEach((e) => {
        const d = new Date(e.spent_at);
        const key = d.toLocaleDateString(undefined, { month: "short", year: "2-digit" });
        if (months[key]) months[key].expenses += Number(e.amount || 0);
      });
      setMonthly(Object.entries(months).map(([month, v]) => ({ month, ...v })));

      // Top products
      const pAgg: Record<string, { revenue: number; units: number; name: string }> = {};
      (sales ?? []).forEach((s) => {
        if (!s.product_id) return;
        const p = productMap.get(s.product_id);
        const name = p?.name ?? "Unknown";
        if (!pAgg[s.product_id]) pAgg[s.product_id] = { revenue: 0, units: 0, name };
        pAgg[s.product_id].revenue += Number(s.total || 0);
        pAgg[s.product_id].units += Number(s.quantity || 0);
      });
      const ranked = Object.values(pAgg).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
      setTopProducts(ranked);

      // By category
      const cAgg: Record<string, number> = {};
      (sales ?? []).forEach((s) => {
        if (!s.product_id) return;
        const cat = productMap.get(s.product_id)?.category ?? "Uncategorized";
        cAgg[cat] = (cAgg[cat] ?? 0) + Number(s.total || 0);
      });
      setByCategory(Object.entries(cAgg).map(([name, value]) => ({ name, value })));

      // Totals
      const revenue = (sales ?? []).reduce((s, x) => s + Number(x.total || 0), 0);
      const exp = (expenses ?? []).reduce((s, x) => s + Number(x.amount || 0), 0);
      const units = (sales ?? []).reduce((s, x) => s + Number(x.quantity || 0), 0);
      setTotals({ revenue, expenses: exp, profit: revenue - exp, units });
    })();
  }, [user]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Reports & Analytics</h1>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={DollarSign} label="Revenue" value={format(totals.revenue)} />
        <KpiCard icon={TrendingUp} label="Expenses" value={format(totals.expenses)} />
        <KpiCard icon={Trophy} label="Profit" value={format(totals.profit)} />
        <KpiCard icon={Package} label="Units sold" value={totals.units.toString()} />
      </div>

      <Card className="p-5">
        <h2 className="mb-4 font-semibold">Revenue vs Expenses (last 6 months)</h2>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={monthly}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" />
            <YAxis />
            <Tooltip formatter={(v: number) => format(v)} />
            <Legend />
            <Line type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={2} />
            <Line type="monotone" dataKey="expenses" stroke="#ef4444" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Top products by revenue</h2>
          {topProducts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sales data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={topProducts} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis type="category" dataKey="name" width={100} />
                <Tooltip formatter={(v: number) => format(v)} />
                <Bar dataKey="revenue" fill="#2563eb" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Sales by category</h2>
          {byCategory.length === 0 ? (
            <p className="text-sm text-muted-foreground">No category data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={byCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                  {byCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v: number) => format(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="mb-4 font-semibold">Product ranking</h2>
        <div className="space-y-2">
          {topProducts.map((p, i) => (
            <div key={p.name} className="flex items-center justify-between rounded-lg border p-3">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">
                  #{i + 1}
                </div>
                <div>
                  <p className="font-medium">{p.name}</p>
                  <p className="text-xs text-muted-foreground">{p.units} units sold</p>
                </div>
              </div>
              <p className="font-semibold">{format(p.revenue)}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-bold">{value}</p>
        </div>
        <Icon className="h-8 w-8 text-muted-foreground" />
      </div>
    </Card>
  );
}
