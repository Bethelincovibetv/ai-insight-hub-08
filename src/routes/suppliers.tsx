// Suppliers — directory of vendors a business buys from.
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Truck, Plus, Trash2, Search, Phone, Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { BulkActionBar } from "@/components/BulkActionBar";
import { useSelection } from "@/hooks/useSelection";

export const Route = createFileRoute("/suppliers")({
  head: () => ({
    meta: [
      { title: "Suppliers — Track Sales AI" },
      { name: "description", content: "Keep every supplier's contact details and notes in one place." },
      { property: "og:title", content: "Suppliers — Track Sales AI" },
      { property: "og:description", content: "Your vendor directory: contacts, companies and notes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <AppShell>
      <Suppliers />
    </AppShell>
  ),
});

interface Supplier {
  id: string;
  name: string;
  company: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
}

const blank = { name: "", company: "", phone: "", email: "", address: "", notes: "" };

function Suppliers() {
  const { user } = useAuth();
  const { effectiveOwnerId } = useAccess();
  const ownerId = effectiveOwnerId ?? user?.id ?? "";
  const [rows, setRows] = useState<Supplier[]>([]);
  const [form, setForm] = useState({ ...blank });
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  

  const load = useCallback(async () => {
    if (!ownerId) return;
    setLoading(true);
    const { data } = await supabase
      .from("suppliers")
      .select("id, name, company, phone, email, address, notes")
      .eq("user_id", ownerId)
      .order("name");
    setRows((data ?? []) as Supplier[]);
    setLoading(false);
  }, [ownerId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((r) =>
      [r.name, r.company, r.phone, r.email].filter(Boolean).some((v) => String(v).toLowerCase().includes(needle)),
    );
  }, [rows, q]);

  const selection = useSelection(useMemo(() => filtered.map((r) => r.id), [filtered]));



  const add = async () => {
    if (!form.name.trim()) return toast.error("Supplier name is required");
    const { error } = await supabase.from("suppliers").insert({
      user_id: ownerId,
      name: form.name.trim(),
      company: form.company.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      notes: form.notes.trim() || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Supplier added");
    setForm({ ...blank });
    load();
  };

  const removeMany = async (ids: string[]) => {
    const { error } = await supabase.from("suppliers").delete().in("id", ids);
    if (error) return toast.error(error.message);
    toast.success(`${ids.length} supplier(s) deleted`);
    selection.clear();
    load();
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Truck className="h-6 w-6" /> Suppliers
        </h1>
        <p className="text-sm text-muted-foreground">Know who you buy from, and reach them fast.</p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add a supplier</CardTitle>
          <CardDescription>Only the name is required.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Label className="text-xs">Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs">Company</Label>
              <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs">Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs">Email</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="lg:col-span-2">
              <Label className="text-xs">Address</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
          </div>
          <div>
            <Label className="text-xs">Notes</Label>
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <Button onClick={add}>
            <Plus className="mr-1 h-4 w-4" /> Add supplier
          </Button>
        </CardContent>
      </Card>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search suppliers" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">No suppliers yet.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <Card key={s.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Checkbox
                    checked={selection.isSelected(s.id)}
                    onCheckedChange={() => selection.toggle(s.id)}
                    aria-label={`Select ${s.name}`}
                  />
                  <div>
                    <p className="font-semibold">{s.name}</p>
                    {s.company && <p className="text-xs text-muted-foreground">{s.company}</p>}
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => removeMany([s.id])} aria-label={`Delete ${s.name}`}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <div className="mt-3 space-y-1 text-sm">
                {s.phone && (
                  <a href={`tel:${s.phone}`} className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
                    <Phone className="h-3.5 w-3.5" /> {s.phone}
                  </a>
                )}
                {s.email && (
                  <a href={`mailto:${s.email}`} className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
                    <Mail className="h-3.5 w-3.5" /> {s.email}
                  </a>
                )}
                {s.address && <p className="text-xs text-muted-foreground">{s.address}</p>}
                {s.notes && <p className="text-xs text-muted-foreground">{s.notes}</p>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <BulkActionBar
        count={selection.count}
        onClear={selection.clear}
        onDelete={() => removeMany(selection.ids)}
        label="supplier"
      />

    </div>
  );
}
