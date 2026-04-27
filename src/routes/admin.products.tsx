import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/lib/currency";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Trash2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/products")({ component: AdminProducts });

interface Row { id: string; name: string; price: number; stock: number; user_id: string; profile?: string | null; }

function AdminProducts() {
  const { format } = useCurrency();
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");

  const load = async () => {
    const [{ data: products }, { data: profiles }] = await Promise.all([
      supabase.from("products").select("id, name, price, stock, user_id").order("created_at", { ascending: false }).limit(500),
      supabase.from("profiles").select("id, business_name, full_name"),
    ]);
    const pmap = new Map((profiles ?? []).map((p) => [p.id, p.business_name ?? p.full_name]));
    setRows((products ?? []).map((p) => ({ ...p, profile: pmap.get(p.user_id) ?? null })));
  };
  useEffect(() => { load(); }, []);

  const onDelete = async (id: string) => {
    if (!confirm("Delete this product permanently?")) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); load(); }
  };

  const filtered = rows.filter((r) => {
    const q = search.toLowerCase();
    return !q || r.name.toLowerCase().includes(q) || (r.profile ?? "").toLowerCase().includes(q);
  });

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">All Products</h1>
          <p className="text-sm text-muted-foreground">Across every business. Delete spam or duplicates.</p>
        </div>
        <div className="relative max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search products or business..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
        </div>
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Business</TableHead><TableHead className="text-right">Price</TableHead><TableHead className="text-right">Stock</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-muted-foreground">{r.profile ?? "—"}</TableCell>
                  <TableCell className="text-right">{format(r.price)}</TableCell>
                  <TableCell className="text-right">{r.stock}</TableCell>
                  <TableCell><Button variant="ghost" size="icon" onClick={() => onDelete(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </AdminShell>
  );
}
