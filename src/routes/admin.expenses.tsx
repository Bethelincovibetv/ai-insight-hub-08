import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/lib/currency";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { BulkActionBar } from "@/components/BulkActionBar";
import { useSelection } from "@/hooks/useSelection";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/expenses")({ component: AdminExpenses });

interface Row { id: string; title: string; amount: number; spent_at: string; user_id: string; profile?: string | null; }

function AdminExpenses() {
  const { format } = useCurrency();
  const [rows, setRows] = useState<Row[]>([]);
  const load = async () => {
    const [{ data: exp }, { data: profiles }] = await Promise.all([
      supabase.from("expenses").select("id, title, amount, spent_at, user_id").order("spent_at", { ascending: false }).limit(500),
      supabase.from("profiles").select("id, business_name, full_name"),
    ]);
    const pmap = new Map((profiles ?? []).map((p) => [p.id, p.business_name ?? p.full_name]));
    setRows((exp ?? []).map((e) => ({ ...e, profile: pmap.get(e.user_id) ?? null })));
  };
  useEffect(() => { load(); }, []);

  const sel = useSelection(rows.map((r) => r.id));
  const bulkDelete = async () => {
    const { error } = await supabase.from("expenses").delete().in("id", sel.ids);
    if (error) return toast.error(error.message);
    toast.success(`${sel.count} expense(s) deleted`);
    sel.clear();
    load();
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete this expense permanently?")) return;
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); load(); }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">All Expenses</h1>
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead className="w-10"><Checkbox checked={sel.allSelected} onCheckedChange={() => sel.toggleAll()} aria-label="Select all" /></TableHead><TableHead>Date</TableHead><TableHead>Title</TableHead><TableHead>Business</TableHead><TableHead className="text-right">Amount</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} data-state={sel.isSelected(r.id) ? "selected" : undefined}>
                  <TableCell><Checkbox checked={sel.isSelected(r.id)} onCheckedChange={() => sel.toggle(r.id)} aria-label="Select expense" /></TableCell>
                  <TableCell className="text-sm text-muted-foreground">{new Date(r.spent_at).toLocaleDateString()}</TableCell>
                  <TableCell className="font-medium">{r.title}</TableCell>
                  <TableCell>{r.profile ?? "—"}</TableCell>
                  <TableCell className="text-right font-semibold">{format(r.amount)}</TableCell>
                  <TableCell><Button variant="ghost" size="icon" onClick={() => onDelete(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        <BulkActionBar count={sel.count} label="expense" onClear={sel.clear} onDelete={bulkDelete} />
      </div>
    </AdminShell>
  );
}
