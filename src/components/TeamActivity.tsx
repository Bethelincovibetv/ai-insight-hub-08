import { useEffect, useMemo, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCurrency } from "@/lib/currency";

interface Item {
  at: string;
  who: string;
  kind: string;
  label: string;
  amount?: number;
}

/**
 * Shows what the business's staff have been doing recently so the owner has
 * visibility over team activity.
 */
export function TeamActivity({ ownerId, staff }: { ownerId: string; staff: { id: string | null; name: string }[] }) {
  const { format } = useCurrency();
  const [items, setItems] = useState<Item[] | null>(null);
  const [reloading, setReloading] = useState(false);

  const nameFor = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of staff) if (s.id) m.set(s.id, s.name);
    return (id: string | null) => (id ? (m.get(id) ?? (id === ownerId ? "You" : "Team member")) : "Unknown");
  }, [staff, ownerId]);

  const load = async () => {
    setReloading(true);
    const staffIds = staff.map((s) => s.id).filter((v): v is string => !!v);
    const [{ data: appts }, { data: msgs }, { data: orders }, { data: visits }] = await Promise.all([
      supabase
        .from("appointments")
        .select("title, scheduled_at, created_at, created_by")
        .eq("owner_id", ownerId)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("team_messages")
        .select("content, created_at, sender_id")
        .eq("owner_id", ownerId)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("orders")
        .select("order_number, total, created_at, status")
        .eq("owner_id", ownerId)
        .order("created_at", { ascending: false })
        .limit(20),
      staffIds.length
        ? supabase
            .from("site_visits")
            .select("user_id, path, created_at")
            .in("user_id", staffIds)
            .order("created_at", { ascending: false })
            .limit(60)
        : Promise.resolve({ data: [] as { user_id: string | null; path: string; created_at: string }[] }),
    ]);

    const next: Item[] = [
      ...(appts ?? []).map((a) => ({
        at: a.created_at,
        who: nameFor(a.created_by),
        kind: "Appointment",
        label: `Created "${a.title}" for ${new Date(a.scheduled_at).toLocaleDateString()}`,
      })),
      ...(msgs ?? []).map((m) => ({
        at: m.created_at,
        who: nameFor(m.sender_id),
        kind: "Message",
        label: m.content.slice(0, 80),
      })),
      ...(orders ?? []).map((o) => ({
        at: o.created_at,
        who: "Storefront",
        kind: "Order",
        label: `${o.order_number} · ${o.status}`,
        amount: Number(o.total),
      })),
      ...(visits ?? []).map((v) => ({
        at: v.created_at,
        who: nameFor(v.user_id ?? null),
        kind: "Visit",
        label: `Opened ${v.path}`,
      })),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 40);

    setItems(next);
    setReloading(false);
  };

  useEffect(() => {
    if (ownerId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId, staff.length]);

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-primary" /> Team activity
          </CardTitle>
          <CardDescription>Recent actions from you and your staff.</CardDescription>
        </div>
        <Button variant="ghost" size="icon" onClick={load} aria-label="Refresh activity">
          <RefreshCw className={`h-4 w-4 ${reloading ? "animate-spin" : ""}`} />
        </Button>
      </CardHeader>
      <CardContent>
        {items === null ? (
          <p className="text-sm text-muted-foreground">Loading activity…</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No team activity yet.</p>
        ) : (
          <ul className="divide-y">
            {items.map((it, i) => (
              <li key={`${it.kind}-${it.at}-${i}`} className="flex items-start justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="text-[10px]">{it.kind}</Badge>
                    <span className="text-sm font-medium">{it.who}</span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{it.label}</p>
                  <p className="text-[11px] text-muted-foreground">{new Date(it.at).toLocaleString()}</p>
                </div>
                {it.amount !== undefined && <span className="shrink-0 text-sm font-semibold">{format(it.amount)}</span>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
