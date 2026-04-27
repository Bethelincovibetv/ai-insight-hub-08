import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { DollarSign, Users, Package, AlertTriangle, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/lib/currency";
import { OnlineBusinesses } from "@/components/OnlineBusinesses";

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
  const { format } = useCurrency();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [salesRes, custRes, prodRes] = await Promise.all([
        supabase.from("sales").select("total, product_id, products(name)").eq("user_id", user.id),
        supabase.from("customers").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        supabase.from("products").select("id, name, stock, low_stock_threshold").eq("user_id", user.id),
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
  }, [user]);

  const cards = [
    { label: "Revenue", value: format(stats?.revenue ?? 0), icon: DollarSign, tone: "primary" },
    { label: "Customers", value: stats?.customers ?? 0, icon: Users, tone: "accent" },
    { label: "Products", value: stats?.products ?? 0, icon: Package, tone: "accent" },
    { label: "Sales", value: stats?.salesCount ?? 0, icon: TrendingUp, tone: "accent" },
  ];

  return (
    <div className="space-y-6">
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
    </div>
  );
}
