import { useEffect, useState } from "react";
import { TrendingUp, TrendingDown, Package, Users, DollarSign, Sparkles, ShoppingCart } from "lucide-react";

const products = [
  { name: "Ankara Fabric", sold: 142, stock: 28, trend: 12 },
  { name: "Hair Care Kit", sold: 98, stock: 14, trend: 8 },
  { name: "Phone Case", sold: 76, stock: 42, trend: -3 },
  { name: "Body Cream", sold: 64, stock: 9, trend: 18 },
];

const recentSales = [
  { name: "Amaka O.", item: "Ankara Fabric ×2", amount: 18000 },
  { name: "Tunde A.", item: "Hair Care Kit", amount: 7500 },
  { name: "Grace M.", item: "Body Cream ×3", amount: 9000 },
  { name: "John K.", item: "Phone Case", amount: 4500 },
];

function fmt(n: number) {
  return "₦" + n.toLocaleString();
}

export function DashboardMockup() {
  const [revenue, setRevenue] = useState(284500);
  const [orders, setOrders] = useState(47);
  const [pulseIdx, setPulseIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setRevenue((r) => r + Math.floor(Math.random() * 3500) + 500);
      setOrders((o) => o + 1);
      setPulseIdx((i) => (i + 1) % recentSales.length);
    }, 2800);
    return () => clearInterval(t);
  }, []);

  const maxSold = Math.max(...products.map((p) => p.sold));

  return (
    <div className="rounded-2xl border bg-card p-4 shadow-xl md:p-6">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between border-b pb-3">
        <div>
          <div className="text-xs text-muted-foreground">Live dashboard preview</div>
          <div className="text-sm font-semibold">Today's overview</div>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-600">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </span>
          LIVE
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
        <StatCard icon={DollarSign} label="Revenue" value={fmt(revenue)} delta="+12.4%" up />
        <StatCard icon={ShoppingCart} label="Orders" value={String(orders)} delta="+5" up />
        <StatCard icon={Users} label="Customers" value="318" delta="+24" up />
        <StatCard icon={Package} label="Low stock" value="3" delta="-1" up={false} />
      </div>

      {/* Two columns */}
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {/* Product analysis */}
        <div className="rounded-xl border bg-background/60 p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-xs font-semibold">Top products this week</div>
            <div className="text-[10px] text-muted-foreground">units sold</div>
          </div>
          <div className="space-y-2">
            {products.map((p) => (
              <div key={p.name}>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="truncate font-medium">{p.name}</span>
                  <span className={p.trend >= 0 ? "text-emerald-600" : "text-red-500"}>
                    {p.trend >= 0 ? "+" : ""}{p.trend}%
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${(p.sold / maxSold) * 100}%`,
                      background: "var(--gradient-primary)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent sales */}
        <div className="rounded-xl border bg-background/60 p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-xs font-semibold">Recent sales</div>
            <TrendingUp className="h-3 w-3 text-emerald-600" />
          </div>
          <div className="space-y-2">
            {recentSales.map((s, i) => (
              <div
                key={s.name}
                className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px] transition-colors ${
                  i === pulseIdx ? "bg-primary/10" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{s.name}</div>
                  <div className="truncate text-muted-foreground">{s.item}</div>
                </div>
                <div className="ml-2 font-semibold text-foreground">{fmt(s.amount)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* AI insight */}
      <div className="mt-3 flex items-start gap-2 rounded-xl border bg-accent/40 p-3">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <Sparkles className="h-3.5 w-3.5" />
        </div>
        <div className="text-[11px] leading-relaxed">
          <span className="font-semibold">AI insight:</span>{" "}
          <span className="text-muted-foreground">
            Body Cream is selling 18% faster than last week. Restock — only 9 left.
          </span>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  delta,
  up,
}: {
  icon: typeof DollarSign;
  label: string;
  value: string;
  delta: string;
  up: boolean;
}) {
  return (
    <div className="rounded-xl border bg-background/60 p-2.5">
      <div className="mb-1 flex items-center justify-between">
        <Icon className="h-3.5 w-3.5 text-muted-foreground" />
        <span
          className={`flex items-center gap-0.5 text-[10px] font-medium ${
            up ? "text-emerald-600" : "text-red-500"
          }`}
        >
          {up ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
          {delta}
        </span>
      </div>
      <div className="text-sm font-bold leading-tight md:text-base">{value}</div>
      <div className="text-[10px] text-muted-foreground">{label}</div>
    </div>
  );
}
