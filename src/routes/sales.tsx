import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/sales")({
  component: () => (
    <AppShell>
      <Sales />
    </AppShell>
  ),
});

interface Sale {
  id: string;
  quantity: number;
  unit_price: number;
  total: number;
  sold_at: string;
  status: string;
  customers: { name: string } | null;
  products: { name: string } | null;
}

interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
}
interface Customer {
  id: string;
  name: string;
}

const schema = z.object({
  customer_id: z.string().uuid().nullable(),
  product_id: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(100000),
  unit_price: z.coerce.number().min(0).max(1_000_000),
});

function Sales() {
  const { user } = useAuth();
  const [items, setItems] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState<string>("");
  const [customerId, setCustomerId] = useState<string>("none");
  const [unitPrice, setUnitPrice] = useState<number>(0);

  const load = async () => {
    if (!user) return;
    const [s, p, c] = await Promise.all([
      supabase
        .from("sales")
        .select("id, quantity, unit_price, total, sold_at, status, customers(name), products(name)")
        .eq("user_id", user.id)
        .order("sold_at", { ascending: false }),
      supabase.from("products").select("id, name, price, stock").eq("user_id", user.id).order("name"),
      supabase.from("customers").select("id, name").eq("user_id", user.id).order("name"),
    ]);
    if (s.error) toast.error(s.error.message);
    else setItems((s.data ?? []) as unknown as Sale[]);
    setProducts((p.data ?? []) as Product[]);
    setCustomers((c.data ?? []) as Customer[]);
  };

  useEffect(() => {
    load();
  }, [user]);

  useEffect(() => {
    const prod = products.find((p) => p.id === productId);
    if (prod) setUnitPrice(Number(prod.price));
  }, [productId, products]);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const fd = new FormData(e.currentTarget);
    const parsed = schema.safeParse({
      customer_id: customerId === "none" ? null : customerId,
      product_id: productId,
      quantity: fd.get("quantity"),
      unit_price: fd.get("unit_price"),
    });
    if (!parsed.success) {
      toast.error("Pick a product and enter valid quantity & price");
      return;
    }
    const total = parsed.data.quantity * parsed.data.unit_price;
    const { error } = await supabase.from("sales").insert({
      user_id: user.id,
      customer_id: parsed.data.customer_id,
      product_id: parsed.data.product_id,
      quantity: parsed.data.quantity,
      unit_price: parsed.data.unit_price,
      total,
      status: "completed",
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    // decrement stock
    const prod = products.find((p) => p.id === parsed.data.product_id);
    if (prod) {
      await supabase
        .from("products")
        .update({ stock: Math.max(0, prod.stock - parsed.data.quantity) })
        .eq("id", prod.id);
    }
    toast.success("Sale recorded");
    setOpen(false);
    setProductId("");
    setCustomerId("none");
    setUnitPrice(0);
    load();
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete this sale?")) return;
    const { error } = await supabase.from("sales").delete().eq("id", id);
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
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Sales</h1>
          <p className="text-sm text-muted-foreground">{items.length} recorded</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button disabled={products.length === 0}>
              <Plus className="mr-2 h-4 w-4" /> New sale
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Record a sale</DialogTitle>
            </DialogHeader>
            <form onSubmit={onSubmit} className="space-y-3">
              <div>
                <Label>Product *</Label>
                <Select value={productId} onValueChange={setProductId}>
                  <SelectTrigger><SelectValue placeholder="Choose a product" /></SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} (stock: {p.stock})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Customer</Label>
                <Select value={customerId} onValueChange={setCustomerId}>
                  <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— None —</SelectItem>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="quantity">Quantity</Label>
                  <Input id="quantity" name="quantity" type="number" min={1} defaultValue={1} required />
                </div>
                <div>
                  <Label htmlFor="unit_price">Unit price ($)</Label>
                  <Input
                    id="unit_price"
                    name="unit_price"
                    type="number"
                    step="0.01"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(Number(e.target.value))}
                    required
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="submit">Record sale</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-12 text-center">
          <p className="text-muted-foreground">
            {products.length === 0
              ? "Add a product first, then record your sales here."
              : "No sales yet. Record your first one to start tracking revenue."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium text-right">Qty</th>
                  <th className="px-4 py-3 font-medium text-right">Total</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(s.sold_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 font-medium">{s.products?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{s.customers?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-right">{s.quantity}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      ${Number(s.total).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => onDelete(s.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
