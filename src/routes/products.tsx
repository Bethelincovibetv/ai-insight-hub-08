import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Trash2, Pencil, AlertTriangle } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";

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
}

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  sku: z.string().trim().max(50).optional().or(z.literal("")),
  category: z.string().trim().max(50).optional().or(z.literal("")),
  price: z.coerce.number().min(0).max(1_000_000),
  cost: z.coerce.number().min(0).max(1_000_000),
  stock: z.coerce.number().int().min(0).max(1_000_000),
  low_stock_threshold: z.coerce.number().int().min(0).max(1_000_000),
});

function Products() {
  const { user } = useAuth();
  const { format } = useCurrency();
  const [items, setItems] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const load = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("user_id", user.id)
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
      price: fd.get("price"),
      cost: fd.get("cost"),
      stock: fd.get("stock"),
      low_stock_threshold: fd.get("low_stock_threshold"),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    const payload = {
      user_id: user.id,
      name: parsed.data.name,
      sku: parsed.data.sku || null,
      category: parsed.data.category || null,
      price: parsed.data.price,
      cost: parsed.data.cost,
      stock: parsed.data.stock,
      low_stock_threshold: parsed.data.low_stock_threshold,
    };
    const { error } = editing
      ? await supabase.from("products").update(payload).eq("id", editing.id)
      : await supabase.from("products").insert(payload);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success(editing ? "Product updated" : "Product added");
      setOpen(false);
      setEditing(null);
      load();
    }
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
            if (!o) setEditing(null);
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="price">Price ({useCurrency().symbol})</Label>
                  <Input id="price" name="price" type="number" step="0.01" defaultValue={editing?.price ?? 0} required />
                </div>
                <div>
                  <Label htmlFor="cost">Cost ({useCurrency().symbol})</Label>
                  <Input id="cost" name="cost" type="number" step="0.01" defaultValue={editing?.cost ?? 0} required />
                </div>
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
              <DialogFooter>
                <Button type="submit">{editing ? "Save" : "Create"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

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
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 font-medium text-right">Price</th>
                  <th className="px-4 py-3 font-medium text-right">Stock</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {items.map((p) => {
                  const low = p.stock <= p.low_stock_threshold;
                  return (
                    <tr key={p.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <div className="font-medium">{p.name}</div>
                        {p.category && <div className="text-xs text-muted-foreground">{p.category}</div>}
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
                      <td className="px-4 py-3 text-right">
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
    </div>
  );
}
