import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/lib/currency";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/admin/users")({
  component: AdminUsers,
});

interface Row {
  id: string;
  full_name: string | null;
  business_name: string | null;
  gender: string | null;
  currency: string | null;
  created_at: string;
  role: string;
  customers: number;
  products: number;
  sales_total: number;
  expenses_total: number;
}

function AdminUsers() {
  const { format } = useCurrency();
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [{ data: profiles }, { data: roles }, { data: customers }, { data: products }, { data: sales }, { data: expenses }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, business_name, gender, currency, created_at"),
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("customers").select("user_id"),
        supabase.from("products").select("user_id"),
        supabase.from("sales").select("user_id, total"),
        supabase.from("expenses").select("user_id, amount"),
      ]);
      const rolesMap = new Map(roles?.map((r) => [r.user_id, r.role]) ?? []);
      const count = (a: { user_id: string }[] | null, id: string) => a?.filter((x) => x.user_id === id).length ?? 0;
      const sum = (a: { user_id: string; total?: number; amount?: number }[] | null, id: string, k: "total" | "amount") =>
        a?.filter((x) => x.user_id === id).reduce((s, x) => s + Number(x[k] ?? 0), 0) ?? 0;
      setRows((profiles ?? []).map((p) => ({
        ...p,
        role: rolesMap.get(p.id) ?? "member",
        customers: count(customers, p.id),
        products: count(products, p.id),
        sales_total: sum(sales as never, p.id, "total"),
        expenses_total: sum(expenses as never, p.id, "amount"),
      })));
      setLoading(false);
    })();
  }, []);

  const filtered = rows.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (u.full_name ?? "").toLowerCase().includes(q)
      || (u.business_name ?? "").toLowerCase().includes(q)
      || (u.gender ?? "").toLowerCase().includes(q)
      || (u.role ?? "").toLowerCase().includes(q);
  });

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Users & Businesses</h1>
          <p className="text-sm text-muted-foreground">Click a row to open the full business profile and manage their data.</p>
        </div>
        <div className="relative max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search by name, business, role..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
        </div>
        <Card className="overflow-x-auto">
          {loading ? <p className="p-6 text-muted-foreground">Loading…</p> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Business</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Currency</TableHead>
                  <TableHead className="text-right">Customers</TableHead>
                  <TableHead className="text-right">Products</TableHead>
                  <TableHead className="text-right">Sales</TableHead>
                  <TableHead className="text-right">Expenses</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((u) => (
                  <TableRow key={u.id} className="hover:bg-accent/50">
                    <TableCell className="font-medium">
                      <Link to="/profile/$userId" params={{ userId: u.id }} className="hover:underline">{u.full_name ?? "—"}</Link>
                    </TableCell>
                    <TableCell>{u.business_name ?? "—"}</TableCell>
                    <TableCell><Badge variant={u.role === "admin" ? "default" : "secondary"}>{u.role}</Badge></TableCell>
                    <TableCell>{u.currency ?? "NGN"}</TableCell>
                    <TableCell className="text-right">{u.customers}</TableCell>
                    <TableCell className="text-right">{u.products}</TableCell>
                    <TableCell className="text-right">{format(u.sales_total)}</TableCell>
                    <TableCell className="text-right">{format(u.expenses_total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </AdminShell>
  );
}
