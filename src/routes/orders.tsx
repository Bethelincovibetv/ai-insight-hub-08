import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { useCurrency } from "@/lib/currency";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, ChevronUp, Phone, MapPin } from "lucide-react";
import { format as formatDate } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/orders")({
  component: () => (<AppShell><Orders /></AppShell>),
});

interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string | null;
  customer_address: string | null;
  notes: string | null;
  status: string;
  total: number;
  created_at: string;
}
interface Item { id: string; name: string; quantity: number; unit_price: number; total: number; }

const STATUSES = ["new", "preparing", "ready", "completed", "cancelled"] as const;
const colors: Record<string, string> = {
  new: "bg-blue-500/15 text-blue-700",
  preparing: "bg-amber-500/15 text-amber-700",
  ready: "bg-green-500/15 text-green-700",
  completed: "bg-muted text-muted-foreground",
  cancelled: "bg-destructive/15 text-destructive",
};

function playOrderSound() {
  try {
    const AC = (window.AudioContext || (window as any).webkitAudioContext);
    const ctx = new AC();
    const now = ctx.currentTime;
    [880, 1175, 1568].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0, now + i * 0.13);
      g.gain.linearRampToValueAtTime(0.3, now + i * 0.13 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.13 + 0.4);
      o.connect(g).connect(ctx.destination);
      o.start(now + i * 0.13); o.stop(now + i * 0.13 + 0.5);
    });
  } catch {}
}

function Orders() {
  const { user } = useAuth();
  const _access = useAccess();
  const ownerId: string = _access.effectiveOwnerId ?? user?.id ?? "";
  const { format } = useCurrency();
  const [orders, setOrders] = useState<Order[]>([]);
  const [items, setItems] = useState<Record<string, Item[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const seenIds = useRef<Set<string>>(new Set());
  const initLoaded = useRef(false);

  const load = async () => {
    if (!user || !ownerId) return;
    const { data } = await supabase.from("orders").select("*").eq("owner_id", ownerId).order("created_at", { ascending: false });
    const list = (data ?? []) as Order[];
    if (!initLoaded.current) {
      list.forEach(o => seenIds.current.add(o.id));
      initLoaded.current = true;
    }
    setOrders(list);
  };

  useEffect(() => { load(); }, [user, ownerId]);

  useEffect(() => {
    if (!user || !ownerId) return;
    const ch = supabase.channel("orders-rt").on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: `owner_id=eq.${ownerId}` }, (payload: any) => {
      if (payload.eventType === "INSERT" && payload.new && !seenIds.current.has(payload.new.id)) {
        seenIds.current.add(payload.new.id);
        playOrderSound();
        toast.success(`🛎️ New order from ${payload.new.customer_name}`);
      }
      load();
    }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user, ownerId]);

  const toggle = async (id: string) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    if (!items[id]) {
      const { data } = await supabase.from("order_items").select("*").eq("order_id", id);
      setItems(p => ({ ...p, [id]: (data ?? []) as Item[] }));
    }
  };

  const setStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("orders").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else toast.success("Updated");
    load();
  };

  const filtered = filter === "all" ? orders : orders.filter(o => o.status === filter);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Orders</h1>
        <p className="text-sm text-muted-foreground">{orders.length} total — {orders.filter(o => o.status === "new").length} new</p>
      </div>

      <Announcements ownerId={ownerId ?? undefined} />

      <div className="flex gap-2 overflow-x-auto">
        {["all", ...STATUSES].map(s => (
          <button key={s} onClick={() => setFilter(s)} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm capitalize ${filter === s ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/70"}`}>{s}</button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">No orders.</Card>
      ) : (
        <div className="space-y-3">
          {filtered.map(o => (
            <Card key={o.id} className="overflow-hidden">
              <button onClick={() => toggle(o.id)} className="w-full p-4 flex items-center gap-3 text-left hover:bg-muted/30">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold">{o.customer_name}</span>
                    <Badge className={`${colors[o.status]} border-0 capitalize`}>{o.status}</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5 font-mono">{o.order_number} • {formatDate(new Date(o.created_at), "MMM d, h:mm a")}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold">{format(Number(o.total))}</div>
                </div>
                {expanded === o.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {expanded === o.id && (
                <div className="border-t p-4 space-y-3 bg-muted/20">
                  <div className="flex flex-wrap gap-3 text-sm">
                    {o.customer_phone && <a className="inline-flex items-center gap-1 text-primary" href={`tel:${o.customer_phone}`}><Phone className="h-3.5 w-3.5" /> {o.customer_phone}</a>}
                    {o.customer_address && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {o.customer_address}</span>}
                  </div>
                  {o.notes && <div className="text-sm bg-background rounded-lg p-2 border"><span className="font-medium">Notes: </span>{o.notes}</div>}
                  <div className="space-y-1.5">
                    {(items[o.id] ?? []).map(i => (
                      <div key={i.id} className="flex justify-between text-sm">
                        <span>{i.quantity}× {i.name}</span>
                        <span className="font-medium">{format(Number(i.total))}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2 border-t">
                    {STATUSES.filter(s => s !== o.status).map(s => (
                      <Button key={s} size="sm" variant="outline" className="capitalize" onClick={() => setStatus(o.id, s)}>{s}</Button>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

interface Announcement { id: string; title: string; body: string | null; active: boolean; created_at: string; }

function Announcements({ ownerId }: { ownerId: string | undefined }) {
  const [list, setList] = useState<Announcement[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [open, setOpen] = useState(false);

  const load = async () => {
    if (!ownerId) return;
    const { data } = await supabase.from("storefront_announcements").select("*").eq("owner_id", ownerId).order("created_at", { ascending: false });
    setList((data ?? []) as Announcement[]);
  };
  useEffect(() => { load(); }, [ownerId]);

  const submit = async () => {
    if (!ownerId || !title.trim()) return;
    const { error } = await supabase.from("storefront_announcements").insert({ owner_id: ownerId, title: title.trim(), body: body.trim() || null });
    if (error) return toast.error(error.message);
    toast.success("Posted to storefront");
    setTitle(""); setBody(""); setOpen(false); load();
  };
  const toggle = async (a: Announcement) => {
    await supabase.from("storefront_announcements").update({ active: !a.active }).eq("id", a.id);
    load();
  };
  const remove = async (id: string) => {
    await supabase.from("storefront_announcements").delete().eq("id", id);
    load();
  };

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="font-semibold">Storefront announcements</h2>
          <p className="text-xs text-muted-foreground">Show updates to customers on your menu page.</p>
        </div>
        <Button size="sm" onClick={() => setOpen(o => !o)}>{open ? "Cancel" : "+ New"}</Button>
      </div>
      {open && (
        <div className="space-y-2 mb-3 border rounded-lg p-3 bg-muted/30">
          <input className="w-full border rounded px-2 py-1.5 text-sm" placeholder="Title (e.g. Open today till 10pm)" value={title} onChange={e => setTitle(e.target.value)} maxLength={100} />
          <textarea className="w-full border rounded px-2 py-1.5 text-sm" rows={2} placeholder="Details (optional)" value={body} onChange={e => setBody(e.target.value)} maxLength={500} />
          <Button size="sm" onClick={submit}>Post</Button>
        </div>
      )}
      <div className="space-y-2">
        {list.length === 0 ? <p className="text-xs text-muted-foreground">No announcements yet.</p> : list.map(a => (
          <div key={a.id} className="flex items-start justify-between gap-2 border rounded-lg p-2 text-sm">
            <div className="flex-1 min-w-0">
              <div className="font-medium">{a.title}</div>
              {a.body && <div className="text-xs text-muted-foreground whitespace-pre-wrap">{a.body}</div>}
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" onClick={() => toggle(a)}>{a.active ? "Hide" : "Show"}</Button>
              <Button size="sm" variant="ghost" onClick={() => remove(a.id)}>×</Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
