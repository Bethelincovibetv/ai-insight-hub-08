import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { DollarSign, Users, Package, AlertTriangle, TrendingUp, HeartPulse } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { useCurrency } from "@/lib/currency";
import { OnlineBusinesses } from "@/components/OnlineBusinesses";
import { DashboardSlider } from "@/components/DashboardSlider";
import { FinancialHealthCard } from "@/components/FinancialHealthCard";

export const Route = createFileRoute("/dashboard")({
  component: () => (
    <AppShell>
      <Dashboard />
    </AppShell>
  ),
});

interface Stats {
  revenue: number;
  customers: number;
  products: number;
  lowStock: number;
  salesCount: number;
  topProducts: { name: string; total: number }[];
}

function Dashboard() {
  const { user } = useAuth();
  const { effectiveOwnerId } = useAccess();
  const { format } = useCurrency();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    if (!user || !effectiveOwnerId) return;
    (async () => {
      const [salesRes, custRes, prodRes] = await Promise.all([
        supabase.from("sales").select("total, product_id, products(name)").eq("user_id", effectiveOwnerId),
        supabase.from("customers").select("id", { count: "exact", head: true }).eq("user_id", effectiveOwnerId),
        supabase.from("products").select("id, name, stock, low_stock_threshold").eq("user_id", effectiveOwnerId),
      ]);
      const sales = (salesRes.data ?? []) as Array<{ total: number; product_id: string | null; products: { name: string } | null }>;
      const products = prodRes.data ?? [];
      const revenue = sales.reduce((s, r) => s + Number(r.total ?? 0), 0);
      const lowStock = products.filter((p) => p.stock <= p.low_stock_threshold).length;
      const map = new Map<string, number>();
      for (const s of sales) {
        const name = s.products?.name ?? "Unknown";
        map.set(name, (map.get(name) ?? 0) + Number(s.total ?? 0));
      }
      const topProducts = [...map.entries()]
        .map(([name, total]) => ({ name, total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);
      setStats({
        revenue,
        customers: custRes.count ?? 0,
        products: products.length,
        lowStock,
        salesCount: sales.length,
        topProducts,
      });
    })();
  }, [user, effectiveOwnerId]);

  const cards = [
    { label: "Revenue", value: format(stats?.revenue ?? 0), icon: DollarSign, tone: "primary" },
    { label: "Customers", value: stats?.customers ?? 0, icon: Users, tone: "accent" },
    { label: "Products", value: stats?.products ?? 0, icon: Package, tone: "accent" },
    { label: "Sales", value: stats?.salesCount ?? 0, icon: TrendingUp, tone: "accent" },
  ];

  return (
    <div className="space-y-6">
      <DashboardSlider />

      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Dashboard</h1>
          <p className="text-sm text-muted-foreground">A snapshot of your business.</p>
        </div>
        <OnlineBusinesses />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{label}</span>
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                  tone === "primary" ? "text-primary-foreground" : "bg-accent text-accent-foreground"
                }`}
                style={tone === "primary" ? { background: "var(--gradient-primary)" } : undefined}
              >
                <Icon className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 text-2xl font-semibold">{value}</div>
          </div>
        ))}
      </div>

      <FinancialHealthCard />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <h3 className="font-semibold">Top products</h3>
          <p className="text-xs text-muted-foreground">Ranked by revenue</p>
          <div className="mt-4 space-y-3">
            {(stats?.topProducts ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No sales yet. Add a sale to see top products.</p>
            ) : (
              stats!.topProducts.map((p, idx) => {
                const max = stats!.topProducts[0].total || 1;
                return (
                  <div key={p.name}>
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">
                        {idx + 1}. {p.name}
                      </span>
                      <span className="text-muted-foreground">{format(p.total)}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(p.total / max) * 100}%`,
                          background: "var(--gradient-primary)",
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" />
            <h3 className="font-semibold">Low stock alerts</h3>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {stats?.lowStock ?? 0} product{stats?.lowStock === 1 ? "" : "s"} need restocking.
          </p>
          <a href="/products" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
            View products →
          </a>
        </div>
      </div>

      {/* Business Health */}
      {stats && (() => {
        const lowRatio = stats.products > 0 ? stats.lowStock / stats.products : 0;
        let score = 100;
        if (stats.salesCount === 0) score -= 30;
        if (stats.products === 0) score -= 25;
        if (stats.customers === 0) score -= 15;
        score -= Math.round(lowRatio * 30);
        score = Math.max(0, Math.min(100, score));
        const tone = score >= 75 ? "text-success" : score >= 45 ? "text-warning" : "text-destructive";
        const label = score >= 75 ? "Healthy" : score >= 45 ? "Needs attention" : "At risk";
        const tips: string[] = [];
        if (stats.salesCount === 0) tips.push("Record your first sale to start tracking revenue.");
        if (stats.products === 0) tips.push("Add products to begin managing your stock.");
        if (stats.customers === 0) tips.push("Add customers so you can track who buys what.");
        if (stats.lowStock > 0) tips.push(`Restock ${stats.lowStock} item${stats.lowStock === 1 ? "" : "s"} running low.`);
        if (tips.length === 0) tips.push("Great work — keep recording sales daily for the sharpest insights.");
        return (
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <HeartPulse className={`h-5 w-5 ${tone}`} />
              <h3 className="font-semibold">Business Health</h3>
              <span className={`ml-auto text-2xl font-bold ${tone}`}>{score}<span className="text-sm font-normal text-muted-foreground">/100</span></span>
            </div>
            <p className={`mt-1 text-sm font-medium ${tone}`}>{label}</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full" style={{ width: `${score}%`, background: "var(--gradient-primary)" }} />
            </div>
            <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
              {tips.map((t, i) => <li key={i} className="flex gap-2"><span className="text-primary">•</span>{t}</li>)}
            </ul>
          </div>
        );
      })()}
    </div>
  );
}
