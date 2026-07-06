// Top Earners dashboard — leaderboards of top revenue-generating products
// and customers over a selectable time window. Read-only view sourced from
// the sales table (RLS scopes to the signed-in owner).
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Trophy, Package, Users, TrendingUp } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/lib/currency";

export const Route = createFileRoute("/top-earners")({
  component: () => <AppShell><TopEarners /></AppShell>,
});

type SaleRow = {
  quantity: number | null;
  total: number | null;
  sold_at: string | null;
  products: { name: string | null } | null;
  customers: { name: string | null } | null;
};

type Row = { name: string; revenue: number; units: number };

const WINDOWS = [
  { key: "7", label: "Last 7 days", days: 7 },
  { key: "30", label: "Last 30 days", days: 30 },
  { key: "90", label: "Last 90 days", days: 90 },
  { key: "365", label: "Last 12 months", days: 365 },
  { key: "all", label: "All time", days: 0 },
];

function TopEarners() {
  const { user } = useAuth();
  const { format } = useCurrency();
  const [win, setWin] = useState("30");
  const [rows, setRows] = useState<SaleRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      const cfg = WINDOWS.find((w) => w.key === win)!;
      let q = supabase
        .from("sales")
        .select("quantity,total,sold_at,products(name),customers(name)")
        .eq("user_id", user.id);
      if (cfg.days > 0) {
        const since = new Date(Date.now() - cfg.days * 86400000).toISOString();
        q = q.gte("sold_at", since);
      }
      const { data } = await q.order("sold_at", { ascending: false }).limit(5000);
      setRows((data as unknown as SaleRow[]) ?? []);
      setLoading(false);
    })();
  }, [user, win]);

  const { products, customers, totals } = useMemo(() => {
    const p = new Map<string, Row>();
    const c = new Map<string, Row>();
    let revenue = 0;
    let units = 0;
    for (const r of rows) {
      const rev = Number(r.total ?? 0);
      const qty = Number(r.quantity ?? 0);
      revenue += rev;
      units += qty;
      const pname = r.products?.name ?? "Unlinked product";
      const cname = r.customers?.name ?? "Walk-in";
      const pe = p.get(pname) ?? { name: pname, revenue: 0, units: 0 };
      pe.revenue += rev; pe.units += qty; p.set(pname, pe);
      const ce = c.get(cname) ?? { name: cname, revenue: 0, units: 0 };
      ce.revenue += rev; ce.units += qty; c.set(cname, ce);
    }
    const sort = (m: Map<string, Row>) => [...m.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10);
    return { products: sort(p), customers: sort(c), totals: { revenue, units, orders: rows.length } };
  }, [rows]);

  const maxProd = products[0]?.revenue || 1;
  const maxCust = customers[0]?.revenue || 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Trophy className="h-6 w-6 text-amber-500" /> Sales Earner Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">See who and what is driving your revenue.</p>
        </div>
        <Select value={win} onValueChange={setWin}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {WINDOWS.map((w) => <SelectItem key={w.key} value={w.key}>{w.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs uppercase text-muted-foreground">Total revenue</p>
          <p className="mt-1 text-2xl font-bold">{format(totals.revenue)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-muted-foreground">Units sold</p>
          <p className="mt-1 text-2xl font-bold">{totals.units.toLocaleString()}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-muted-foreground">Orders</p>
          <p className="mt-1 text-2xl font-bold">{totals.orders.toLocaleString()}</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Leaderboard
          title="Top-earning products"
          icon={<Package className="h-5 w-5" />}
          rows={products}
          max={maxProd}
          format={format}
          empty="No product sales in this window."
        />
        <Leaderboard
          title="Top-earning customers"
          icon={<Users className="h-5 w-5" />}
          rows={customers}
          max={maxCust}
          format={format}
          empty="No customer sales in this window."
        />
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!loading && rows.length === 0 && (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          <TrendingUp className="mx-auto mb-2 h-6 w-6" />
          No sales recorded in this window yet.
        </Card>
      )}
    </div>
  );
}

function Leaderboard({
  title, icon, rows, max, format, empty,
}: {
  title: string;
  icon: React.ReactNode;
  rows: Row[];
  max: number;
  format: (n: number) => string;
  empty: string;
}) {
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">{icon} {title}</div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.name} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2 truncate">
                  <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                    i === 0 ? "bg-amber-100 text-amber-700"
                    : i === 1 ? "bg-slate-200 text-slate-700"
                    : i === 2 ? "bg-orange-100 text-orange-700"
                    : "bg-muted text-muted-foreground"
                  }`}>{i + 1}</span>
                  <span className="truncate">{r.name}</span>
                </span>
                <span className="shrink-0 font-semibold">{format(r.revenue)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${Math.max(4, (r.revenue / max) * 100)}%` }}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">{r.units.toLocaleString()} units</p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
