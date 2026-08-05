import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Trash2, Pencil, Mail, Phone, Building2 } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { BulkActionBar } from "@/components/BulkActionBar";
import { useSelection } from "@/hooks/useSelection";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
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
import { ContactActions } from "@/components/ContactActions";

export const Route = createFileRoute("/customers")({
  component: () => (
    <AppShell>
      <Customers />
    </AppShell>
  ),
});

interface Customer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  status: string;
  notes: string | null;
}

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  company: z.string().trim().max(100).optional().or(z.literal("")),
  status: z.enum(["lead", "active", "inactive"]),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

function Customers() {
  const { user } = useAuth();
  const _access = useAccess();
  const ownerId: string = _access.effectiveOwnerId ?? user?.id ?? "";
  const [items, setItems] = useState<Customer[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  const load = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .eq("user_id", ownerId)
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setItems((data ?? []) as Customer[]);
  };

  useEffect(() => {
    load();
  }, [user]);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const fd = new FormData(e.currentTarget);
    const parsed = schema.safeParse({
      name: fd.get("name"),
      email: fd.get("email") || "",
      phone: fd.get("phone") || "",
      company: fd.get("company") || "",
      status: fd.get("status") || "lead",
      notes: fd.get("notes") || "",
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    const payload = {
      user_id: ownerId,
      name: parsed.data.name,
      email: parsed.data.email || null,
      phone: parsed.data.phone || null,
      company: parsed.data.company || null,
      status: parsed.data.status,
      notes: parsed.data.notes || null,
    };
    const { error } = editing
      ? await supabase.from("customers").update(payload).eq("id", editing.id)
      : await supabase.from("customers").insert(payload);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success(editing ? "Customer updated" : "Customer added");
      setOpen(false);
      setEditing(null);
      load();
    }
  };

  const sel = useSelection(items.map((i) => i.id));
  const bulkDelete = async () => {
    const { error } = await supabase.from("customers").delete().in("id", sel.ids);
    if (error) return toast.error(error.message);
    toast.success(`${sel.count} customer(s) deleted`);
    sel.clear();
    load();
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete this customer?")) return;
    const { error } = await supabase.from("customers").delete().eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Deleted");
      load();
    }
  };

  const statusTone: Record<string, string> = {
    lead: "bg-warning/15 text-warning-foreground border-warning/30",
    active: "bg-success/15 text-success border-success/30",
    inactive: "bg-muted text-muted-foreground",
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Customers</h1>
          <p className="text-sm text-muted-foreground">{items.length} total</p>
        </div>
        <Dialog
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) setEditing(null);
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" /> New customer
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit customer" : "New customer"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={onSubmit} className="space-y-3">
              <div>
                <Label htmlFor="name">Name *</Label>
                <Input id="name" name="name" defaultValue={editing?.name ?? ""} required maxLength={100} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" name="email" type="email" defaultValue={editing?.email ?? ""} maxLength={255} />
                </div>
                <div>
                  <Label htmlFor="phone">Phone</Label>
                  <Input id="phone" name="phone" defaultValue={editing?.phone ?? ""} maxLength={30} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="company">Company</Label>
                  <Input id="company" name="company" defaultValue={editing?.company ?? ""} maxLength={100} />
                </div>
                <div>
                  <Label htmlFor="status">Status</Label>
                  <Select name="status" defaultValue={editing?.status ?? "lead"}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="lead">Lead</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="notes">Notes</Label>
                <Textarea id="notes" name="notes" defaultValue={editing?.notes ?? ""} maxLength={1000} rows={3} />
              </div>
              <DialogFooter>
                <Button type="submit">{editing ? "Save" : "Create"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-12 text-center">
          <p className="text-muted-foreground">No customers yet. Add your first one to get started.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <div key={c.id} className={`rounded-2xl border bg-card p-5 shadow-sm ${sel.isSelected(c.id) ? "ring-2 ring-primary" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2">
                  <Checkbox className="mt-1" checked={sel.isSelected(c.id)} onCheckedChange={() => sel.toggle(c.id)} aria-label="Select customer" />
                  <div className="min-w-0">
                  <h3 className="truncate font-semibold">{c.name}</h3>
                  {c.company && (
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                      <Building2 className="h-3 w-3" /> {c.company}
                    </p>
                  )}
                  </div>
                </div>
                <Badge className={`shrink-0 border ${statusTone[c.status] ?? ""}`} variant="outline">
                  {c.status}
                </Badge>
              </div>
              <div className="mt-3 space-y-1 text-sm text-muted-foreground">
                {c.email && (
                  <p className="flex items-center gap-2 truncate">
                    <Mail className="h-3 w-3" /> {c.email}
                  </p>
                )}
                {c.phone && (
                  <p className="flex items-center gap-2">
                    <Phone className="h-3 w-3" /> {c.phone}
                  </p>
                )}
              </div>
              <div className="mt-3">
                <ContactActions
                  phone={c.phone}
                  email={c.email}
                  message={`Hi ${c.name}, `}
                />
              </div>
              <div className="mt-4 flex justify-end gap-1">

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditing(c);
                    setOpen(true);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => onDelete(c.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <BulkActionBar count={sel.count} label="customer" onClear={sel.clear} onDelete={bulkDelete} />
    </div>
  );
}
