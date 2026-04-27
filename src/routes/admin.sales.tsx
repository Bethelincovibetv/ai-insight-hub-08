import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/lib/currency";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/sales")({ component: AdminSales });

interface Row { id: string; total: number; quantity: number; sold_at: string; user_id: string; profile?: string | null; }

function AdminSales() {
  const { format } = useCurrency();
  const [rows, setRows] = useState<Row[]>([]);
  const load = async () => {
    const [{ data: sales }, { data: profiles }] = await Promise.all([
      supabase.from("sales").select("id, total, quantity, sold_at, user_id").order("sold_at", { ascending: false }).limit(500),
      supabase.from("profiles").select("id, business_name, full_name"),
    ]);
    const pmap = new Map((profiles ?? []).map((p) => [p.id, p.business_name ?? p.full_name]));
    setRows((sales ?? []).map((s) => ({ ...s, profile: pmap.get(s.user_id) ?? null })));
  };
  useEffect(() => { load(); }, []);

  const onDelete = async (id: string) => {
    if (!confirm("Delete this sale permanently?")) return;
    const { error } = await supabase.from("sales").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); load(); }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">All Sales</h1>
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Business</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Total</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-sm text-muted-foreground">{new Date(r.sold_at).toLocaleDateString()}</TableCell>
                  <TableCell>{r.profile ?? "—"}</TableCell>
                  <TableCell className="text-right">{r.quantity}</TableCell>
                  <TableCell className="text-right font-semibold">{format(r.total)}</TableCell>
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
