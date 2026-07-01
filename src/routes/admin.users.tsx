import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/lib/currency";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { KeyRound, Search } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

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

const ROLES = ["member", "support_admin", "admin"] as const;

function AdminUsers() {
  const { format } = useCurrency();
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [pwdOpen, setPwdOpen] = useState<{ id: string; name: string } | null>(null);
  const [newPwd, setNewPwd] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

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
    setPwdOpen(null); setNewPwd("");
  };

  const load = async () => {
    setLoading(true);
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
  };
  useEffect(() => { load(); }, []);

  const changeRole = async (userId: string, role: string) => {
    // Replace user's roles row with the chosen role
    const { error: delErr } = await supabase.from("user_roles").delete().eq("user_id", userId);
    if (delErr) { toast.error(delErr.message); return; }
    const { error: insErr } = await supabase.from("user_roles").insert({ user_id: userId, role: role as "admin" | "member" | "support_admin" });
    if (insErr) { toast.error(insErr.message); return; }
    toast.success(`Role set to ${role}`);
    setRows((rs) => rs.map((r) => r.id === userId ? { ...r, role } : r));
  };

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
          <p className="text-sm text-muted-foreground">Click a name to open the full business profile. Set role to make someone a customer support agent or admin.</p>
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
                  <TableHead className="text-right">Password</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((u) => (
                  <TableRow key={u.id} className="hover:bg-accent/50">
                    <TableCell className="font-medium">
                      <Link to="/profile/$userId" params={{ userId: u.id }} className="hover:underline">{u.full_name ?? "—"}</Link>
                    </TableCell>
                    <TableCell>{u.business_name ?? "—"}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Badge variant={u.role === "admin" ? "default" : "secondary"}>{u.role}</Badge>
                        <Select value={u.role} onValueChange={(v) => changeRole(u.id, v)}>
                          <SelectTrigger className="h-7 w-36 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    </TableCell>
                    <TableCell>{u.currency ?? "NGN"}</TableCell>
                    <TableCell className="text-right">{u.customers}</TableCell>
                    <TableCell className="text-right">{u.products}</TableCell>
                    <TableCell className="text-right">{format(u.sales_total)}</TableCell>
                    <TableCell className="text-right">{format(u.expenses_total)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => { setNewPwd(""); setPwdOpen({ id: u.id, name: u.full_name ?? u.business_name ?? "user" }); }}>
                        <KeyRound className="h-3.5 w-3.5 mr-1" /> Set
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>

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
    </AdminShell>
  );
}
