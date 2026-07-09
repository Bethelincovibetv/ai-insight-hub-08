import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Eye, Users, Globe, Smartphone, TrendingUp } from "lucide-react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

export const Route = createFileRoute("/admin/visitors")({ component: AdminVisitors });

interface Visit {
  id: string;
  session_id: string;
  user_id: string | null;
  path: string;
  referrer: string | null;
  user_agent: string | null;
  device: string | null;
  created_at: string;
}

function AdminVisitors() {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<7 | 30 | 90>(30);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const since = new Date();
      since.setDate(since.getDate() - range);
      const { data } = await supabase
        .from("site_visits")
        .select("*")
        .gte("created_at", since.toISOString())
        .order("created_at", { ascending: false })
        .limit(5000);
      setVisits((data as Visit[]) ?? []);
      setLoading(false);
    })();
  }, [range]);

  const stats = useMemo(() => {
    const total = visits.length;
    const uniqueSessions = new Set(visits.map((v) => v.session_id)).size;
    const signedIn = visits.filter((v) => v.user_id).length;
    const today = visits.filter((v) => {
      const d = new Date(v.created_at);
      const now = new Date();
      return d.toDateString() === now.toDateString();
    }).length;

    // Daily counts
    const byDay = new Map<string, number>();
    for (const v of visits) {
      const key = new Date(v.created_at).toISOString().slice(0, 10);
      byDay.set(key, (byDay.get(key) ?? 0) + 1);
    }
    const chart = Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date: date.slice(5), count }));

    // Top pages
    const byPath = new Map<string, number>();
    for (const v of visits) byPath.set(v.path, (byPath.get(v.path) ?? 0) + 1);
    const topPages = Array.from(byPath.entries()).sort(([, a], [, b]) => b - a).slice(0, 8);

    // Referrers
    const byRef = new Map<string, number>();
    for (const v of visits) {
      const r = v.referrer ? new URL(v.referrer.startsWith("http") ? v.referrer : `https://${v.referrer}`).hostname : "direct";
      byRef.set(r, (byRef.get(r) ?? 0) + 1);
    }
    const topRefs = Array.from(byRef.entries()).sort(([, a], [, b]) => b - a).slice(0, 6);

    // Devices
    const byDevice = new Map<string, number>();
    for (const v of visits) byDevice.set(v.device ?? "unknown", (byDevice.get(v.device ?? "unknown") ?? 0) + 1);

    return { total, uniqueSessions, signedIn, today, chart, topPages, topRefs, byDevice };
  }, [visits]);

  const kpi = [
    { label: "Total visits", value: stats.total, icon: Eye, grad: "grad-1" },
    { label: "Unique visitors", value: stats.uniqueSessions, icon: Users, grad: "grad-2" },
    { label: "Signed-in visits", value: stats.signedIn, icon: TrendingUp, grad: "grad-3" },
    { label: "Today", value: stats.today, icon: Globe, grad: "grad-4" },
  ];

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <Eye className="h-6 w-6 text-primary" /> Site Visitors
            </h1>
            <p className="text-sm text-muted-foreground">Live traffic analytics for your app.</p>
          </div>
          <div className="flex gap-1 rounded-lg border p-1">
            {[7, 30, 90].map((r) => (
              <button
                key={r}
                onClick={() => setRange(r as 7 | 30 | 90)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  range === r ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"
                }`}
              >
                Last {r}d
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {kpi.map((k) => (
            <Card key={k.label} className="overflow-hidden">
              <CardContent className="flex items-center gap-3 p-4">
                <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-white shadow-md ${k.grad}`}>
                  <k.icon className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs uppercase text-muted-foreground">{k.label}</div>
                  <div className="text-2xl font-bold">{loading ? "…" : k.value.toLocaleString()}</div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Visits over time</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats.chart}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="var(--primary)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader><CardTitle className="text-base">Top pages</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                {stats.topPages.map(([path, count]) => (
                  <li key={path} className="flex items-center justify-between gap-2">
                    <span className="truncate">{path}</span>
                    <span className="font-mono text-xs text-muted-foreground">{count}</span>
                  </li>
                ))}
                {stats.topPages.length === 0 && <li className="text-xs text-muted-foreground">No data.</li>}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Top referrers</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                {stats.topRefs.map(([ref, count]) => (
                  <li key={ref} className="flex items-center justify-between gap-2">
                    <span className="truncate">{ref}</span>
                    <span className="font-mono text-xs text-muted-foreground">{count}</span>
                  </li>
                ))}
                {stats.topRefs.length === 0 && <li className="text-xs text-muted-foreground">No data.</li>}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Devices</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                {Array.from(stats.byDevice.entries()).map(([device, count]) => (
                  <li key={device} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2">
                      <Smartphone className="h-3.5 w-3.5" /> {device}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">{count}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminShell>
  );
}
