import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useIsAdmin } from "@/hooks/useAdmin";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useCurrency } from "@/lib/currency";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Shield, Users as UsersIcon, ShoppingBag, Package, Receipt, Search } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/admin")({
  component: AdminPage,
});

interface UserRow {
  id: string;
  full_name: string | null;
  business_name: string | null;
  gender: string | null;
  currency: string | null;
  created_at: string;
  role?: string;
  customers?: number;
  products?: number;
  sales_total?: number;
  expenses_total?: number;
}

function AdminPage() {
  const navigate = useNavigate();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { features, setFlag, loading: flagsLoading } = usePlatformSettings();
  const { format } = useCurrency();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!adminLoading && !isAdmin) {
      toast.error("Admin access required");
      navigate({ to: "/dashboard" });
    }
  }, [adminLoading, isAdmin, navigate]);

  useEffect(() => {
    if (!isAdmin) return;
    (async () => {
      const [{ data: profiles }, { data: roles }, { data: customers }, { data: products }, { data: sales }, { data: expenses }] =
        await Promise.all([
          supabase.from("profiles").select("id, full_name, business_name, gender, currency, created_at"),
          supabase.from("user_roles").select("user_id, role"),
          supabase.from("customers").select("user_id"),
          supabase.from("products").select("user_id"),
          supabase.from("sales").select("user_id, total"),
          supabase.from("expenses").select("user_id, amount"),
        ]);

      const rolesMap = new Map(roles?.map((r) => [r.user_id, r.role]) ?? []);
      const count = (arr: { user_id: string }[] | null, id: string) =>
        arr?.filter((x) => x.user_id === id).length ?? 0;
      const sum = (arr: { user_id: string; total?: number; amount?: number }[] | null, id: string, key: "total" | "amount") =>
        arr?.filter((x) => x.user_id === id).reduce((s, x) => s + Number(x[key] ?? 0), 0) ?? 0;

      const rows: UserRow[] = (profiles ?? []).map((p) => ({
        ...p,
        role: rolesMap.get(p.id) ?? "member",
        customers: count(customers, p.id),
        products: count(products, p.id),
        sales_total: sum(sales as never, p.id, "total"),
        expenses_total: sum(expenses as never, p.id, "amount"),
      }));
      setUsers(rows);
      setLoadingUsers(false);
    })();
  }, [isAdmin]);

  if (adminLoading || !isAdmin) {
    return (
      <AppShell>
        <div className="flex h-64 items-center justify-center text-muted-foreground">Checking access…</div>
      </AppShell>
    );
  }

  const totals = users.reduce(
    (acc, u) => ({
      users: acc.users + 1,
      customers: acc.customers + (u.customers ?? 0),
      products: acc.products + (u.products ?? 0),
      sales: acc.sales + (u.sales_total ?? 0),
      expenses: acc.expenses + (u.expenses_total ?? 0),
    }),
    { users: 0, customers: 0, products: 0, sales: 0, expenses: 0 },
  );

  const handleToggle = async (key: string, value: boolean) => {
    try {
      await setFlag(key, value);
      toast.success(`${key} ${value ? "enabled" : "disabled"}`);
    } catch (e) {
      toast.error("Failed to update");
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Shield className="h-7 w-7 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">Admin Console</h1>
            <p className="text-sm text-muted-foreground">Platform-wide management & feature controls</p>
          </div>
        </div>

        {/* Platform stats */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard icon={<UsersIcon className="h-4 w-4" />} label="Users" value={totals.users.toString()} />
          <StatCard icon={<UsersIcon className="h-4 w-4" />} label="Customers" value={totals.customers.toString()} />
          <StatCard icon={<Package className="h-4 w-4" />} label="Products" value={totals.products.toString()} />
          <StatCard icon={<ShoppingBag className="h-4 w-4" />} label="Total Sales" value={format(totals.sales)} />
          <StatCard icon={<Receipt className="h-4 w-4" />} label="Total Expenses" value={format(totals.expenses)} />
        </div>

        {/* Feature toggles */}
        <Card>
          <CardHeader>
            <CardTitle>Platform Features</CardTitle>
            <CardDescription>Switch any feature on or off for all users.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {flagsLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              features.map((f) => (
                <div key={f.feature_key} className="flex items-start justify-between gap-4 rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <Label className="text-base">{f.label}</Label>
                    {f.description && <p className="text-sm text-muted-foreground">{f.description}</p>}
                  </div>
                  <Switch checked={f.enabled} onCheckedChange={(v) => handleToggle(f.feature_key, v)} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Users */}
        <Card>
          <CardHeader>
            <CardTitle>All Users</CardTitle>
            <CardDescription>Click a row to open their profile. Search by name, business, or gender.</CardDescription>
            <div className="relative mt-2">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search users..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>
          </CardHeader>
          <CardContent>
            {loadingUsers ? (
              <p className="text-sm text-muted-foreground">Loading users…</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Business</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Gender</TableHead>
                      <TableHead>Currency</TableHead>
                      <TableHead className="text-right">Customers</TableHead>
                      <TableHead className="text-right">Products</TableHead>
                      <TableHead className="text-right">Sales</TableHead>
                      <TableHead className="text-right">Expenses</TableHead>
                      <TableHead>Joined</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users
                      .filter((u) => {
                        if (!search.trim()) return true;
                        const q = search.toLowerCase();
                        return (
                          (u.full_name ?? "").toLowerCase().includes(q) ||
                          (u.business_name ?? "").toLowerCase().includes(q) ||
                          (u.gender ?? "").toLowerCase().includes(q) ||
                          (u.role ?? "").toLowerCase().includes(q)
                        );
                      })
                      .map((u) => (
                      <TableRow key={u.id} className="cursor-pointer hover:bg-accent/50">
                        <TableCell className="font-medium">
                          <Link to="/profile/$userId" params={{ userId: u.id }} className="hover:underline">
                            {u.full_name ?? "—"}
                          </Link>
                        </TableCell>
                        <TableCell>{u.business_name ?? "—"}</TableCell>
                        <TableCell>
                          <Badge variant={u.role === "admin" ? "default" : "secondary"}>{u.role}</Badge>
                        </TableCell>
                        <TableCell className="capitalize">{u.gender ?? "—"}</TableCell>
                        <TableCell>{u.currency ?? "NGN"}</TableCell>
                        <TableCell className="text-right">{u.customers}</TableCell>
                        <TableCell className="text-right">{u.products}</TableCell>
                        <TableCell className="text-right">{format(u.sales_total ?? 0)}</TableCell>
                        <TableCell className="text-right">{format(u.expenses_total ?? 0)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(u.created_at).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {icon}
          {label}
        </div>
        <div className="mt-1 text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  );
}
