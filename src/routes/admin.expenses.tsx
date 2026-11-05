import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/lib/currency";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ExternalLink, Search, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { BulkActionBar } from "@/components/BulkActionBar";
import { useSelection } from "@/hooks/useSelection";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/expenses")({
  head: () => ({ meta: [{ title: "All expenses — Track Sales AI Admin" }] }),
  component: AdminExpenses,
});

interface Profile { id: string; full_name: string | null; business_name: string | null; avatar_url: string | null; phone: string | null }
interface Row { id: string; title: string; amount: number; spent_at: string; user_id: string; category: string | null; notes: string | null; receipt_url: string | null }

const PAGE = 1000;

function AdminExpenses() {
  const { format } = useCurrency();
  const [rows, setRows] = useState<Row[]>([]);
  const [profiles, setProfiles] = useState<Map<string, Profile>>(new Map());
  const [search, setSearch] = useState("");
  const [userFilter, setUserFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    // Fetch every expense in pages so no record is ever hidden by a row limit.
    const all: Row[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("expenses")
        .select("id, title, amount, spent_at, user_id, category, notes, receipt_url")
        .order("spent_at", { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) { toast.error(error.message); break; }
      all.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    const { data: profs } = await supabase.from("profiles").select("id, full_name, business_name, avatar_url, phone");
    setProfiles(new Map((profs ?? []).map((p) => [p.id, p])));
    setRows(all);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const nameOf = (id: string) => {
    const p = profiles.get(id);
    return p?.full_name || p?.business_name || p?.phone || `User ${id.slice(0, 8)}`;
  };

  const users = useMemo(() => {
    const ids = Array.from(new Set(rows.map((r) => r.user_id)));
    return ids.map((id) => ({ id, name: nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name));
  }, [rows, profiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (userFilter !== "all" && r.user_id !== userFilter) return false;
      if (!q) return true;
      const p = profiles.get(r.user_id);
      return [r.title, r.category, p?.full_name, p?.business_name, p?.phone].some((v) => v?.toLowerCase().includes(q));
    });
  }, [rows, search, userFilter, profiles]);

  const total = filtered.reduce((s, r) => s + Number(r.amount), 0);
  const sel = useSelection(filtered.map((r) => r.id));

  const bulkDelete = async () => {
    if (!confirm(`Delete ${sel.count} expense(s) permanently?`)) return;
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
        <div className="grid gap-3 sm:grid-cols-3">
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total shown</p><p className="text-xl font-bold">{format(total)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Expense records</p><p className="text-xl font-bold">{filtered.length}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Users with expenses</p><p className="text-xl font-bold">{users.length}</p></CardContent></Card>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search by user, business, phone, title or category" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={userFilter} onValueChange={setUserFilter}>
            <SelectTrigger className="sm:w-64"><SelectValue placeholder="All users" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All users</SelectItem>
              {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="w-10"><Checkbox checked={sel.allSelected} onCheckedChange={() => sel.toggleAll()} aria-label="Select all" /></TableHead>
              <TableHead>User</TableHead><TableHead>Date</TableHead><TableHead>Expense</TableHead>
              <TableHead className="text-right">Amount</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {loading && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">Loading…</TableCell></TableRow>}
              {!loading && filtered.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No expenses found</TableCell></TableRow>}
              {filtered.map((r) => {
                const p = profiles.get(r.user_id);
                return (
                  <TableRow key={r.id} data-state={sel.isSelected(r.id) ? "selected" : undefined}>
                    <TableCell><Checkbox checked={sel.isSelected(r.id)} onCheckedChange={() => sel.toggle(r.id)} aria-label="Select expense" /></TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 min-w-[180px]">
                        <Avatar className="h-8 w-8"><AvatarImage src={p?.avatar_url ?? undefined} /><AvatarFallback>{nameOf(r.user_id).slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{nameOf(r.user_id)}</p>
                          <p className="truncate text-xs text-muted-foreground">{p?.business_name ?? p?.phone ?? r.user_id.slice(0, 8)}</p>
                        </div>
                        <Link to="/profile/$userId" params={{ userId: r.user_id }} className="text-muted-foreground hover:text-primary" aria-label="Open profile"><ExternalLink className="h-3.5 w-3.5" /></Link>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground whitespace-nowrap">{new Date(r.spent_at).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <p className="font-medium">{r.title}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {r.category && <Badge variant="secondary">{r.category}</Badge>}
                        {r.receipt_url && <a href={r.receipt_url} target="_blank" rel="noreferrer" className="text-xs text-primary underline">Receipt</a>}
                      </div>
                      {r.notes && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{r.notes}</p>}
                    </TableCell>
                    <TableCell className="text-right font-semibold whitespace-nowrap">{format(r.amount)}</TableCell>
                    <TableCell><Button variant="ghost" size="icon" onClick={() => onDelete(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
        <BulkActionBar count={sel.count} label="expense" onClear={sel.clear} onDelete={bulkDelete} />
      </div>
    </AdminShell>
  );
}
