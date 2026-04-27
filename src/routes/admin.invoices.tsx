import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/lib/currency";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/invoices")({ component: AdminInvoices });

interface Row { id: string; invoice_number: string; total: number; status: string; issue_date: string; user_id: string; profile?: string | null; }

function AdminInvoices() {
  const { format } = useCurrency();
  const [rows, setRows] = useState<Row[]>([]);
  const load = async () => {
    const [{ data: inv }, { data: profiles }] = await Promise.all([
      supabase.from("invoices").select("id, invoice_number, total, status, issue_date, user_id").order("issue_date", { ascending: false }).limit(500),
      supabase.from("profiles").select("id, business_name, full_name"),
    ]);
    const pmap = new Map((profiles ?? []).map((p) => [p.id, p.business_name ?? p.full_name]));
    setRows((inv ?? []).map((i) => ({ ...i, profile: pmap.get(i.user_id) ?? null })));
  };
  useEffect(() => { load(); }, []);

  const onDelete = async (id: string) => {
    if (!confirm("Delete this invoice permanently?")) return;
    const { error } = await supabase.from("invoices").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); load(); }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">All Invoices</h1>
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Invoice #</TableHead><TableHead>Business</TableHead><TableHead>Status</TableHead><TableHead>Issued</TableHead><TableHead className="text-right">Total</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.invoice_number}</TableCell>
                  <TableCell>{r.profile ?? "—"}</TableCell>
                  <TableCell><Badge variant="secondary">{r.status}</Badge></TableCell>
                  <TableCell className="text-sm text-muted-foreground">{new Date(r.issue_date).toLocaleDateString()}</TableCell>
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
