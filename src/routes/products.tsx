import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Trash2, Pencil, AlertTriangle, PackagePlus, ImageIcon, Upload } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { BulkActionBar } from "@/components/BulkActionBar";
import { useSelection } from "@/hooks/useSelection";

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
import { Badge } from "@/components/ui/badge";
import { format as formatDate } from "date-fns";

export const Route = createFileRoute("/products")({
  component: () => (
    <AppShell>
      <Products />
    </AppShell>
  ),
});

interface Product {
  id: string;
  name: string;
  sku: string | null;
  price: number;
  cost: number;
  stock: number;
  low_stock_threshold: number;
  category: string | null;
  last_restocked_at: string | null;
  image_url: string | null;
  description: string | null;
  is_available: boolean;
}

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  sku: z.string().trim().max(50).optional().or(z.literal("")),
  category: z.string().trim().max(50).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  price: z.coerce.number().min(0).max(1_000_000),
  stock: z.coerce.number().int().min(0).max(1_000_000),
  low_stock_threshold: z.coerce.number().int().min(0).max(1_000_000),
});

function Products() {
  const { user } = useAuth();
  const _access = useAccess();
  const ownerId: string = _access.effectiveOwnerId ?? user?.id ?? "";
  const { format, symbol } = useCurrency();
  const [items, setItems] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [createdAt, setCreatedAt] = useState<string>(new Date().toISOString().slice(0, 10));
  const [restockOpen, setRestockOpen] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState<number>(0);
  const [restockDate, setRestockDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [restockNotes, setRestockNotes] = useState<string>("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const onPickImage = (f: File | null) => {
    setImageFile(f);
    setImagePreview(f ? URL.createObjectURL(f) : null);
  };

  const uploadImage = async (productId: string): Promise<string | null> => {
    if (!imageFile || !user) return null;
    setUploading(true);
    try {
      const ext = imageFile.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${ownerId}/${productId}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("product-images").upload(path, imageFile, {
        cacheControl: "3600", upsert: true, contentType: imageFile.type,
      });
      if (error) { toast.error(error.message); return null; }
      const { data } = supabase.storage.from("product-images").getPublicUrl(path);
      return data.publicUrl;
    } finally { setUploading(false); }
  };

  const load = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("user_id", ownerId)
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setItems((data ?? []) as Product[]);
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
      sku: fd.get("sku") || "",
      category: fd.get("category") || "",
      description: fd.get("description") || "",
      price: fd.get("price"),
      stock: fd.get("stock"),
      low_stock_threshold: fd.get("low_stock_threshold"),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    const restockedAtIso = createdAt ? new Date(createdAt).toISOString() : new Date().toISOString();
    const isAvailable = fd.get("is_available") !== null;
    const payload = {
      user_id: ownerId,
      name: parsed.data.name,
      sku: parsed.data.sku || null,
      category: parsed.data.category || null,
      description: parsed.data.description || null,
      is_available: isAvailable,
      price: parsed.data.price,
      cost: 0,
      stock: parsed.data.stock,
      low_stock_threshold: parsed.data.low_stock_threshold,
      last_restocked_at: restockedAtIso,
    };
    const { data: saved, error } = editing
      ? await supabase.from("products").update(payload).eq("id", editing.id).select().single()
      : await supabase.from("products").insert(payload).select().single();
    if (error || !saved) {
      toast.error(error?.message ?? "Failed");
      return;
    }
    if (imageFile) {
      const url = await uploadImage(saved.id);
      if (url) {
        await supabase.from("products").update({ image_url: url }).eq("id", saved.id);
      }
    }
    if (!editing && parsed.data.stock > 0) {
      await supabase.from("product_restock_logs").insert({
        user_id: ownerId,
        product_id: saved.id,
        quantity: parsed.data.stock,
        restocked_at: restockedAtIso,
        notes: "Initial stock",
      });
    }
    toast.success(editing ? "Product updated" : "Product added");
    setOpen(false);
    setEditing(null);
    setCreatedAt(new Date().toISOString().slice(0, 10));
    setImageFile(null);
    setImagePreview(null);
    load();
  };

  const submitRestock = async () => {
    if (!user || !restockOpen) return;
    if (restockQty <= 0) return toast.error("Enter quantity");
    const iso = new Date(restockDate).toISOString();
    const { error: e1 } = await supabase.from("product_restock_logs").insert({
      user_id: ownerId,
      product_id: restockOpen.id,
      quantity: restockQty,
      restocked_at: iso,
      notes: restockNotes || null,
    });
    if (e1) return toast.error(e1.message);
    const { error: e2 } = await supabase
      .from("products")
      .update({ stock: restockOpen.stock + restockQty, last_restocked_at: iso })
      .eq("id", restockOpen.id);
    if (e2) return toast.error(e2.message);
    toast.success("Restock recorded");
    setRestockOpen(null);
    setRestockQty(0);
    setRestockNotes("");
    setRestockDate(new Date().toISOString().slice(0, 10));
    load();
  };


  const sel = useSelection(items.map((i) => i.id));
  const bulkDelete = async () => {
    const { error } = await supabase.from("products").delete().in("id", sel.ids);
    if (error) return toast.error(error.message);
    toast.success(`${sel.count} product(s) deleted`);
    sel.clear();
    load();
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete this product?")) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Deleted");
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Products & Stock</h1>
          <p className="text-sm text-muted-foreground">{items.length} products</p>
        </div>
        <Dialog
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) { setEditing(null); setImageFile(null); setImagePreview(null); }
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" /> New product
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit product" : "New product"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={onSubmit} className="space-y-3">
              <div>
                <Label htmlFor="name">Name *</Label>
                <Input id="name" name="name" defaultValue={editing?.name ?? ""} required maxLength={100} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="sku">SKU</Label>
                  <Input id="sku" name="sku" defaultValue={editing?.sku ?? ""} maxLength={50} />
                </div>
                <div>
                  <Label htmlFor="category">Category</Label>
                  <Input id="category" name="category" defaultValue={editing?.category ?? ""} maxLength={50} />
                </div>
              </div>
              <div>
                <Label htmlFor="description">Description (shown on storefront)</Label>
                <Textarea id="description" name="description" rows={2} defaultValue={editing?.description ?? ""} maxLength={500} placeholder="e.g. Spicy jollof rice with grilled chicken" />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="is_available" defaultChecked={editing?.is_available ?? true} className="h-4 w-4" />
                <span>Available for ordering on storefront</span>
              </label>
              <div>
                <Label htmlFor="price">Price ({symbol})</Label>
                <Input id="price" name="price" type="number" step="0.01" defaultValue={editing?.price ?? 0} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="stock">Stock</Label>
                  <Input id="stock" name="stock" type="number" defaultValue={editing?.stock ?? 0} required />
                </div>
                <div>
                  <Label htmlFor="low_stock_threshold">Low stock alert</Label>
                  <Input id="low_stock_threshold" name="low_stock_threshold" type="number" defaultValue={editing?.low_stock_threshold ?? 5} required />
                </div>
              </div>
              {!editing && (
                <div>
                  <Label htmlFor="restock_date">Stocked / received on</Label>
                  <Input
                    id="restock_date"
                    type="date"
                    value={createdAt}
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setCreatedAt(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">Optional. Defaults to today — set a past date to backdate when stock arrived.</p>
                </div>
              )}
              <div>
                <Label>Product photo (optional)</Label>
                <div className="mt-1 flex items-center gap-3">
                  <div className="h-16 w-16 overflow-hidden rounded-lg border bg-muted flex items-center justify-center">
                    {imagePreview ? (
                      <img src={imagePreview} alt="Preview" className="h-full w-full object-cover" />
                    ) : editing?.image_url ? (
                      <img src={editing.image_url} alt="Current" className="h-full w-full object-cover" />
                    ) : (
                      <ImageIcon className="h-6 w-6 text-muted-foreground" />
                    )}
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm hover:bg-muted">
                    <Upload className="h-4 w-4" />
                    <span>Choose image</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => onPickImage(e.target.files?.[0] ?? null)} />
                  </label>
                </div>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={uploading}>{uploading ? "Saving..." : editing ? "Save" : "Create"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Restock dialog */}
      <Dialog open={!!restockOpen} onOpenChange={(o) => { if (!o) setRestockOpen(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restock {restockOpen?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="rs_qty">Quantity added</Label>
              <Input id="rs_qty" type="number" min={1} value={restockQty || ""} onChange={(e) => setRestockQty(Number(e.target.value))} />
            </div>
            <div>
              <Label htmlFor="rs_date">Restock date</Label>
              <Input id="rs_date" type="date" value={restockDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setRestockDate(e.target.value)} />
              <p className="mt-1 text-xs text-muted-foreground">Pick a past date to record when the stock actually arrived.</p>
            </div>
            <div>
              <Label htmlFor="rs_notes">Notes (optional)</Label>
              <Textarea id="rs_notes" rows={2} value={restockNotes} onChange={(e) => setRestockNotes(e.target.value)} />
            </div>
          </div>
          <DialogFooter><Button onClick={submitRestock}>Save restock</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-12 text-center">
          <p className="text-muted-foreground">No products yet. Add your first one to track stock.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 w-10">
                    <Checkbox checked={sel.allSelected} onCheckedChange={() => sel.toggleAll()} aria-label="Select all products" />
                  </th>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 font-medium text-right">Price</th>
                  <th className="px-4 py-3 font-medium text-right">Stock</th>
                  <th className="px-4 py-3 font-medium">Last restocked</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {items.map((p) => {
                  const low = p.stock <= p.low_stock_threshold;
                  return (
                    <tr key={p.id} className={`border-b last:border-0 hover:bg-muted/30 ${sel.isSelected(p.id) ? "bg-muted/40" : ""}`}>
                      <td className="px-4 py-3">
                        <Checkbox checked={sel.isSelected(p.id)} onCheckedChange={() => sel.toggle(p.id)} aria-label="Select product" />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {p.image_url ? (
                            <img src={p.image_url} alt={p.name} className="h-10 w-10 rounded-md object-cover border" />
                          ) : (
                            <div className="h-10 w-10 rounded-md border bg-muted flex items-center justify-center">
                              <ImageIcon className="h-4 w-4 text-muted-foreground" />
                            </div>
                          )}
                          <div>
                            <div className="font-medium">{p.name}</div>
                            {p.category && <div className="text-xs text-muted-foreground">{p.category}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{p.sku ?? "—"}</td>
                      <td className="px-4 py-3 text-right">{format(Number(p.price))}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {low && (
                            <Badge variant="outline" className="border-warning/40 bg-warning/15 text-warning-foreground">
                              <AlertTriangle className="mr-1 h-3 w-3" /> Low
                            </Badge>
                          )}
                          <span className="font-medium">{p.stock}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {p.last_restocked_at ? formatDate(new Date(p.last_restocked_at), "MMM d, yyyy") : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant={p.is_available ? "outline" : "secondary"}
                          size="sm"
                          className={p.is_available ? "border-green-500/50 text-green-700" : "bg-muted text-muted-foreground"}
                          onClick={async () => {
                            const { error } = await supabase.from("products").update({ is_available: !p.is_available }).eq("id", p.id);
                            if (error) toast.error(error.message); else { toast.success(!p.is_available ? "Available on storefront" : "Hidden from storefront"); load(); }
                          }}
                          title="Toggle storefront availability"
                        >
                          {p.is_available ? "Available" : "Unavailable"}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => { setRestockOpen(p); setRestockDate(new Date().toISOString().slice(0, 10)); }} title="Restock">
                          <PackagePlus className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => { setEditing(p); setOpen(true); }}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => onDelete(p.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <BulkActionBar count={sel.count} label="product" onClear={sel.clear} onDelete={bulkDelete} />
    </div>
  );
}
