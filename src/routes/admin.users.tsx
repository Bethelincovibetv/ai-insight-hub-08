import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/lib/currency";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  KeyRound,
  Search,
  Users,
  Crown,
  Activity,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { AdminFundWalletDialog } from "@/components/AdminFundWalletDialog";
import { AdminSubscribeDialog } from "@/components/AdminSubscribeDialog";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/users")({
  head: () => ({
    meta: [
      { title: "User management — Track Sales AI Admin" },
      { name: "description", content: "Manage users, plans, roles and activity across Track Sales AI." },
    ],
  }),
  component: AdminUsers,
});

interface Row {
  id: string;
  full_name: string | null;
  business_name: string | null;
  avatar_url: string | null;
  industry: string | null;
  gender: string | null;
  currency: string | null;
  created_at: string;
  role: string;
  plan: string | null;
  sub_status: string | null;
  active_until: string | null;
  customers: number;
  products: number;
  sales_count: number;
  sales_total: number;
  expenses_total: number;
  last_active: string | null;
}

interface ActivityItem {
  at: string;
  kind: string;
  label: string;
  amount?: number;
}

const ROLES = ["member", "support_admin", "admin"] as const;

function planTone(status: string | null) {
  if (status === "active") return "bg-success/15 text-success border-success/30";
  if (status === "trialing") return "bg-warning/15 text-warning-foreground border-warning/30";
  return "bg-muted text-muted-foreground";
}

function initials(name: string | null) {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]!.toUpperCase())
    .join("");
}

function AdminUsers() {
  const { format } = useCurrency();
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [pwdOpen, setPwdOpen] = useState<{ id: string; name: string } | null>(null);
  const [newPwd, setNewPwd] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);
  const [detail, setDetail] = useState<Row | null>(null);
  const [activity, setActivity] = useState<ActivityItem[] | null>(null);
  const [fundUser, setFundUser] = useState<{ id: string; name: string } | null>(null);
  const [subUser, setSubUser] = useState<{ id: string; name: string } | null>(null);

  const setPassword = async () => {
    if (!pwdOpen) return;
    if (newPwd.length < 6) return toast.error("Password must be at least 6 characters");
    setSavingPwd(true);
    const { data, error } = await supabase.functions.invoke("security-reset", {
      body: { action: "admin_set_password", user_id: pwdOpen.id, new_password: newPwd },
    });
    setSavingPwd(false);
    const err = error?.message || (data as { error?: string })?.error;
    if (err) return toast.error(err);
    toast.success(`Password updated for ${pwdOpen.name}`);
    setPwdOpen(null);
    setNewPwd("");
  };

  const load = async () => {
    setLoading(true);
    const [
      { data: profiles },
      { data: roles },
      { data: subs },
      { data: customers },
      { data: products },
      { data: sales },
      { data: expenses },
      { data: visits },
    ] = await Promise.all([
      supabase.from("profiles").select("id, full_name, business_name, avatar_url, industry, gender, currency, created_at"),
      supabase.from("user_roles").select("user_id, role"),
      supabase.from("subscriptions").select("user_id, plan, status, active_until"),
      supabase.from("customers").select("user_id"),
      supabase.from("products").select("user_id"),
      supabase.from("sales").select("user_id, total"),
      supabase.from("expenses").select("user_id, amount"),
      supabase.from("site_visits").select("user_id, created_at").not("user_id", "is", null).order("created_at", { ascending: false }).limit(3000),
    ]);

    const rolesMap = new Map(roles?.map((r) => [r.user_id, r.role]) ?? []);
    const subMap = new Map((subs ?? []).map((s) => [s.user_id, s]));
    const lastActive = new Map<string, string>();
    for (const v of visits ?? []) {
      if (v.user_id && !lastActive.has(v.user_id)) lastActive.set(v.user_id, v.created_at);
    }
    const count = (a: { user_id: string }[] | null, id: string) => a?.filter((x) => x.user_id === id).length ?? 0;
    const sum = (a: { user_id: string; total?: number; amount?: number }[] | null, id: string, k: "total" | "amount") =>
      a?.filter((x) => x.user_id === id).reduce((s, x) => s + Number(x[k] ?? 0), 0) ?? 0;

    setRows(
      (profiles ?? []).map((p) => {
        const sub = subMap.get(p.id);
        return {
          ...p,
          role: rolesMap.get(p.id) ?? "member",
          plan: sub?.plan ?? null,
          sub_status: sub?.status ?? null,
          active_until: sub?.active_until ?? null,
          customers: count(customers, p.id),
          products: count(products, p.id),
          sales_count: count(sales as never, p.id),
          sales_total: sum(sales as never, p.id, "total"),
          expenses_total: sum(expenses as never, p.id, "amount"),
          last_active: lastActive.get(p.id) ?? null,
        };
      }),
    );
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const openDetail = async (row: Row) => {
    setDetail(row);
    setActivity(null);
    const [{ data: sales }, { data: expenses }, { data: invoices }, { data: appts }] = await Promise.all([
      supabase.from("sales").select("total, sold_at, quantity").eq("user_id", row.id).order("sold_at", { ascending: false }).limit(15),
      supabase.from("expenses").select("title, amount, spent_at").eq("user_id", row.id).order("spent_at", { ascending: false }).limit(15),
      supabase.from("invoices").select("invoice_number, total, created_at, status").eq("user_id", row.id).order("created_at", { ascending: false }).limit(15),
      supabase.from("appointments").select("title, scheduled_at").eq("owner_id", row.id).order("scheduled_at", { ascending: false }).limit(15),
    ]);
    const items: ActivityItem[] = [
      ...(sales ?? []).map((s) => ({ at: s.sold_at, kind: "Sale", label: `${s.quantity} item(s) sold`, amount: Number(s.total) })),
      ...(expenses ?? []).map((e) => ({ at: e.spent_at, kind: "Expense", label: e.title, amount: Number(e.amount) })),
      ...(invoices ?? []).map((i) => ({ at: i.created_at, kind: "Invoice", label: `${i.invoice_number} · ${i.status}`, amount: Number(i.total) })),
      ...(appts ?? []).map((a) => ({ at: a.scheduled_at, kind: "Appointment", label: a.title })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    setActivity(items.slice(0, 40));
  };

  const changeRole = async (userId: string, role: string) => {
    const { error: delErr } = await supabase.from("user_roles").delete().eq("user_id", userId);
    if (delErr) return toast.error(delErr.message);
    const { error: insErr } = await supabase
      .from("user_roles")
      .insert({ user_id: userId, role: role as "admin" | "member" | "support_admin" });
    if (insErr) return toast.error(insErr.message);
    toast.success(`Role set to ${role}`);
    setRows((rs) => rs.map((r) => (r.id === userId ? { ...r, role } : r)));
    setDetail((d) => (d && d.id === userId ? { ...d, role } : d));
  };

  const filtered = useMemo(
    () =>
      rows.filter((u) => {
        if (roleFilter !== "all" && u.role !== roleFilter) return false;
        if (statusFilter !== "all") {
          const st = u.sub_status ?? "none";
          if (statusFilter !== st) return false;
        }
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return [u.full_name, u.business_name, u.industry, u.role, u.plan]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      }),
    [rows, search, roleFilter, statusFilter],
  );

  const kpi = [
    { label: "Total users", value: rows.length, icon: Users, grad: "grad-1" },
    { label: "Paid / trialing", value: rows.filter((r) => r.sub_status === "active" || r.sub_status === "trialing").length, icon: Crown, grad: "grad-2" },
    { label: "Admins & support", value: rows.filter((r) => r.role !== "member").length, icon: ShieldCheck, grad: "grad-3" },
    {
      label: "Active last 7d",
      value: rows.filter((r) => r.last_active && Date.now() - new Date(r.last_active).getTime() < 7 * 864e5).length,
      icon: Activity,
      grad: "grad-4",
    },
  ];

  return (
    <AdminShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Users & Businesses</h1>
            <p className="text-sm text-muted-foreground">
              Tap any user to open their full profile, plan and activity history.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpi.map((k) => (
            <Card key={k.label}>
              <CardContent className="flex items-center gap-3 p-3 sm:p-4">
                <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white shadow-md ${k.grad}`}>
                  <k.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[11px] uppercase text-muted-foreground">{k.label}</div>
                  <div className="text-xl font-bold">{loading ? "…" : k.value}</div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search name, business, industry, plan…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="sm:w-40"><SelectValue placeholder="Plan status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="trialing">Trialing</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
              <SelectItem value="none">No plan</SelectItem>
            </SelectContent>
          </Select>
          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger className="sm:w-40"><SelectValue placeholder="Role" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              {ROLES.map((r) => (
                <SelectItem key={r} value={r}>{r}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading users…</p>
        ) : filtered.length === 0 ? (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No users match your filters.</CardContent></Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((u) => (
              <Card key={u.id} className="transition-shadow hover:shadow-md">
                <CardContent className="space-y-3 p-4">
                  <button className="flex w-full items-center gap-3 text-left" onClick={() => openDetail(u)}>
                    <Avatar className="h-11 w-11">
                      <AvatarImage src={u.avatar_url ?? undefined} alt={u.full_name ?? "User"} />
                      <AvatarFallback>{initials(u.business_name ?? u.full_name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{u.business_name ?? u.full_name ?? "Unnamed"}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {u.full_name ?? "—"}{u.industry ? ` · ${u.industry}` : ""}
                      </div>
                    </div>
                    <Badge variant="outline" className={`shrink-0 border ${planTone(u.sub_status)}`}>
                      {u.sub_status ?? "no plan"}
                    </Badge>
                  </button>

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2 text-center">
                    <div>
                      <div className="text-[10px] uppercase text-muted-foreground">Sales</div>
                      <div className="text-sm font-semibold">{format(u.sales_total)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-muted-foreground">Customers</div>
                      <div className="text-sm font-semibold">{u.customers}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-muted-foreground">Products</div>
                      <div className="text-sm font-semibold">{u.products}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Select value={u.role} onValueChange={(v) => changeRole(u.id, v)}>
                      <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {ROLES.map((r) => (
                          <SelectItem key={r} value={r}>{r}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() => {
                        setNewPwd("");
                        setPwdOpen({ id: u.id, name: u.full_name ?? u.business_name ?? "user" });
                      }}
                    >
                      <KeyRound className="mr-1 h-3.5 w-3.5" /> Password
                    </Button>
                    <Button size="sm" variant="outline" className="h-8" onClick={() => setFundUser({ id: u.id, name: u.full_name ?? u.business_name ?? "user" })}>
                      <Wallet className="mr-1 h-3.5 w-3.5" /> Fund wallet
                    </Button>
                    <Button size="sm" variant="outline" className="h-8" onClick={() => setSubUser({ id: u.id, name: u.business_name ?? u.full_name ?? "user" })}>
                      <Crown className="mr-1 h-3.5 w-3.5" /> Subscribe
                    </Button>
                    <Button size="sm" variant="ghost" className="h-8" onClick={() => openDetail(u)}>
                      <Activity className="mr-1 h-3.5 w-3.5" /> Activity
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Full profile + activity */}
      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>User profile</SheetTitle>
          </SheetHeader>
          {detail && (
            <div className="mt-4 space-y-5">
              <div className="flex items-center gap-3">
                <Avatar className="h-14 w-14">
                  <AvatarImage src={detail.avatar_url ?? undefined} alt={detail.full_name ?? "User"} />
                  <AvatarFallback>{initials(detail.business_name ?? detail.full_name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <div className="truncate text-lg font-semibold">{detail.business_name ?? detail.full_name ?? "Unnamed"}</div>
                  <div className="truncate text-sm text-muted-foreground">{detail.full_name ?? "—"}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-sm">
                {[
                  ["Role", detail.role],
                  ["Plan", detail.plan ?? "—"],
                  ["Status", detail.sub_status ?? "no plan"],
                  ["Renews / ends", detail.active_until ? new Date(detail.active_until).toLocaleDateString() : "—"],
                  ["Industry", detail.industry ?? "—"],
                  ["Currency", detail.currency ?? "NGN"],
                  ["Joined", new Date(detail.created_at).toLocaleDateString()],
                  ["Last seen", detail.last_active ? new Date(detail.last_active).toLocaleString() : "—"],
                ].map(([k, v]) => (
                  <div key={k as string} className="rounded-lg border p-2">
                    <div className="text-[10px] uppercase text-muted-foreground">{k}</div>
                    <div className="truncate font-medium">{v as string}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border p-3">
                  <div className="text-[10px] uppercase text-muted-foreground">Total sales</div>
                  <div className="text-lg font-bold">{format(detail.sales_total)}</div>
                  <div className="text-xs text-muted-foreground">{detail.sales_count} transactions</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-[10px] uppercase text-muted-foreground">Total expenses</div>
                  <div className="text-lg font-bold">{format(detail.expenses_total)}</div>
                </div>
              </div>

              <Button asChild variant="outline" size="sm" className="w-full">
                <Link to="/profile/$userId" params={{ userId: detail.id }}>
                  <ExternalLink className="mr-2 h-4 w-4" /> Open public profile
                </Link>
              </Button>

              <div>
                <h4 className="mb-2 text-sm font-semibold">Activity history</h4>
                {activity === null ? (
                  <p className="text-sm text-muted-foreground">Loading activity…</p>
                ) : activity.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {activity.map((a, i) => (
                      <li key={`${a.kind}-${a.at}-${i}`} className="flex items-center justify-between gap-2 p-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="text-[10px]">{a.kind}</Badge>
                            <span className="truncate text-sm">{a.label}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">{new Date(a.at).toLocaleString()}</div>
                        </div>
                        {a.amount !== undefined && (
                          <span className="shrink-0 text-sm font-semibold">{format(a.amount)}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={!!pwdOpen} onOpenChange={(o) => !o && setPwdOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set password for {pwdOpen?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>New password</Label>
            <Input type="text" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="At least 6 characters" />
            <p className="text-xs text-muted-foreground">The user should change it after signing in.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPwdOpen(null)}>Cancel</Button>
            <Button onClick={setPassword} disabled={savingPwd}>{savingPwd ? "Saving..." : "Update password"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AdminFundWalletDialog user={fundUser} onClose={() => setFundUser(null)} />
      <AdminSubscribeDialog target={subUser} onClose={() => setSubUser(null)} onDone={load} />
    </AdminShell>
  );
}
