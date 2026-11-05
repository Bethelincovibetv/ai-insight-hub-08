import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Trash2, Pencil, Receipt } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { BulkActionBar } from "@/components/BulkActionBar";
import { ReceiptScanner } from "@/components/ReceiptScanner";
import { ExportRecordsDialog } from "@/components/ExportRecordsDialog";

import { useSelection } from "@/hooks/useSelection";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { useCurrency } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/expenses")({
  head: () => ({
    meta: [
      { title: "Expenses — Track Sales AI" },
      { name: "description", content: "Record and track your business expenses." },
    ],
  }),
  component: () => (
    <AppShell>
      <Expenses />
    </AppShell>
  ),
});

interface Expense {
  id: string;
  title: string;
  category: string | null;
  amount: number;
  notes: string | null;
  spent_at: string;
}

const CATEGORIES = [
  "Inventory",
  "Rent",
  "Utilities",
  "Salaries",
  "Marketing",
  "Transport",
  "Supplies",
  "Other",
] as const;

const schema = z.object({
  title: z.string().trim().min(1, "Title is required").max(100),
  category: z.string().trim().max(50).optional().or(z.literal("")),
  amount: z.coerce.number().min(0, "Amount must be positive"),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  spent_at: z.string().min(1, "Date is required"),
});

function todayLocalDate() {
  const d = new Date();
  const tz = d.getTimezoneOffset();
  return new Date(d.getTime() - tz * 60000).toISOString().slice(0, 10);
}

function Expenses() {
  const { user } = useAuth();
  const _access = useAccess();
  const ownerId: string = _access.effectiveOwnerId ?? user?.id ?? "";
  const { format } = useCurrency();
  const [items, setItems] = useState<Expense[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const sel = useSelection(items.map((i) => i.id));

  const bulkDelete = async () => {
    const { error } = await supabase.from("expenses").delete().in("id", sel.ids);
    if (error) return toast.error(error.message);
    toast.success(`${sel.count} expense(s) deleted`);
    sel.clear();
    load();
  };

  const load = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("expenses")
      .select("*")
      .eq("user_id", ownerId)
      .order("spent_at", { ascending: false });
    if (error) toast.error(error.message);
    else setItems((data ?? []) as Expense[]);
  };

  useEffect(() => {
    load();
  }, [user]);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const fd = new FormData(e.currentTarget);
    const parsed = schema.safeParse({
      title: fd.get("title"),
      category: fd.get("category") ?? "",
      amount: fd.get("amount"),
      notes: fd.get("notes") ?? "",
      spent_at: fd.get("spent_at"),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }
    const payload = {
      user_id: ownerId,
      title: parsed.data.title,
      category: parsed.data.category || null,
      amount: parsed.data.amount,
      notes: parsed.data.notes || null,
      spent_at: new Date(parsed.data.spent_at).toISOString(),
    };

    if (editing) {
      const { error } = await supabase.from("expenses").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("Expense updated");
    } else {
      const { error } = await supabase.from("expenses").insert(payload);
      if (error) return toast.error(error.message);
      toast.success("Expense recorded");
    }
    setOpen(false);
    setEditing(null);
    load();
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete this expense?")) return;
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Expense deleted");
    load();
  };

  const total = items.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const thisMonth = items
    .filter((e) => {
      const d = new Date(e.spent_at);
      const n = new Date();
      return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
    })
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Expenses</h1>
          <p className="text-sm text-muted-foreground">
            Record what you spend so you know your real profit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <ReceiptScanner onSaved={load} />
        <ExportRecordsDialog
          rows={items}
          name="expenses"
          getDate={(e) => e.spent_at}
          header={["Date", "Title", "Category", "Amount", "Notes"]}
          toRow={(e) => [new Date(e.spent_at).toLocaleDateString(), e.title, e.category ?? "", e.amount, e.notes ?? ""]}
          totalOf={(e) => Number(e.amount)}
        />
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v) setEditing(null);
          }}
        >

          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" /> Record expense
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit expense" : "Record expense"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">What did you spend on?</Label>
                <Input
                  id="title"
                  name="title"
                  defaultValue={editing?.title ?? ""}
                  placeholder="e.g. Shop rent for May"
                  required
                  maxLength={100}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="amount">Amount</Label>
                  <Input
                    id="amount"
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={editing?.amount ?? ""}
                    placeholder="0.00"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="spent_at">Date</Label>
                  <Input
                    id="spent_at"
                    name="spent_at"
                    type="date"
                    defaultValue={
                      editing ? editing.spent_at.slice(0, 10) : todayLocalDate()
                    }
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Select name="category" defaultValue={editing?.category ?? "Other"}>
                  <SelectTrigger id="category">
                    <SelectValue placeholder="Choose a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="notes">Notes (optional)</Label>
                <Textarea
                  id="notes"
                  name="notes"
                  defaultValue={editing?.notes ?? ""}
                  placeholder="Anything else to remember"
                  maxLength={1000}
                />
              </div>
              <DialogFooter>
                <Button type="submit">{editing ? "Save changes" : "Save expense"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        </div>
      </div>


      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border bg-card p-4">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Total recorded
          </div>
          <div className="mt-1 text-2xl font-semibold">{format(total)}</div>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            Spent this month
          </div>
          <div className="mt-1 text-2xl font-semibold">{format(thisMonth)}</div>
        </div>
      </div>

      <div className="rounded-lg border bg-card">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <Receipt className="h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              No expenses yet. Tap "Record expense" to add your first one.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox checked={sel.allSelected} onCheckedChange={() => sel.toggleAll()} aria-label="Select all" />
                </TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((e) => (
                <TableRow key={e.id} data-state={sel.isSelected(e.id) ? "selected" : undefined}>
                  <TableCell>
                    <Checkbox checked={sel.isSelected(e.id)} onCheckedChange={() => sel.toggle(e.id)} aria-label="Select expense" />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {new Date(e.spent_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="font-medium">{e.title}</TableCell>
                  <TableCell>
                    {e.category ? <Badge variant="secondary">{e.category}</Badge> : "—"}
                  </TableCell>
                  <TableCell className="text-right font-semibold">
                    {format(Number(e.amount))}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditing(e);
                          setOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => onDelete(e.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <BulkActionBar count={sel.count} label="expense" onClear={sel.clear} onDelete={bulkDelete} />
    </div>
  );
}
