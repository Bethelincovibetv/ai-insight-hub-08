import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Check, ChevronsUpDown, Search, Download } from "lucide-react";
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
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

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
  category: string | null;
  sku: string | null;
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
  const _access = useAccess();
  const ownerId: string = _access.effectiveOwnerId ?? user?.id ?? "";
  const { format, symbol } = useCurrency();
  const [items, setItems] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [open, setOpen] = useState(false);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [productId, setProductId] = useState<string>("");
  const [customerId, setCustomerId] = useState<string>("none");
  const [unitPrice, setUnitPrice] = useState<number>(0);
  const [soldAt, setSoldAt] = useState<string>("");

  const load = async () => {
    if (!user) return;
    const [s, p, c] = await Promise.all([
      supabase
        .from("sales")
        .select("id, quantity, unit_price, total, sold_at, status, customers(name), products(name)")
        .eq("user_id", ownerId)
        .order("sold_at", { ascending: false }),
      supabase
        .from("products")
        .select("id, name, price, stock, category, sku")
        .eq("user_id", ownerId)
        .order("name"),
      supabase.from("customers").select("id, name").eq("user_id", ownerId).order("name"),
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

  const productsByCategory = useMemo(() => {
    const groups = new Map<string, Product[]>();
    for (const p of products) {
      const cat = p.category?.trim() || "Uncategorized";
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat)!.push(p);
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [products]);

  const selectedProduct = products.find((p) => p.id === productId);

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
    const insertPayload = {
      user_id: ownerId,
      customer_id: parsed.data.customer_id,
      product_id: parsed.data.product_id,
      quantity: parsed.data.quantity,
      unit_price: parsed.data.unit_price,
      total,
      status: "completed",
      ...(soldAt
        ? { sold_at: new Date(`${soldAt}T12:00:00`).toISOString() }
        : {}),
    };
    const { error } = await supabase.from("sales").insert(insertPayload);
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
    setSoldAt("");
    load();
  };

  const sel = useSelection(items.map((i) => i.id));
  const bulkDelete = async () => {
    const { error } = await supabase.from("sales").delete().in("id", sel.ids);
    if (error) return toast.error(error.message);
    toast.success(`${sel.count} sale(s) deleted`);
    sel.clear();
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

  const [exportMonth, setExportMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));

  const csvEscape = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const onExportMonth = () => {
    const [y, m] = exportMonth.split("-").map(Number);
    if (!y || !m) {
      toast.error("Pick a month");
      return;
    }
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 1);
    const rows = items.filter((s) => {
      const d = new Date(s.sold_at);
      return d >= start && d < end;
    });
    if (rows.length === 0) {
      toast.error("No sales in that month");
      return;
    }
    const header = ["Date", "Product", "Customer", "Quantity", "Unit price", "Total", "Status"];
    const body = rows.map((s) =>
      [
        new Date(s.sold_at).toISOString(),
        s.products?.name ?? "",
        s.customers?.name ?? "",
        s.quantity,
        s.unit_price,
        s.total,
        s.status,
      ].map(csvEscape).join(","),
    );
    const total = rows.reduce((sum, r) => sum + Number(r.total || 0), 0);
    const csv = [header.join(","), ...body, "", `Total,,,,,${total},`].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sales-${exportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} sales`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Sales</h1>
          <p className="text-sm text-muted-foreground">{items.length} recorded</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="month"
            value={exportMonth}
            onChange={(e) => setExportMonth(e.target.value)}
            className="h-9 w-[150px]"
          />
          <Button variant="outline" onClick={onExportMonth}>
            <Download className="mr-2 h-4 w-4" /> Export
          </Button>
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
                <Popover open={productPickerOpen} onOpenChange={setProductPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={productPickerOpen}
                      className="w-full justify-between font-normal"
                    >
                      {selectedProduct ? (
                        <span className="flex items-center gap-2 truncate">
                          <span className="truncate">{selectedProduct.name}</span>
                          {selectedProduct.category && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                              {selectedProduct.category}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="flex items-center gap-2 text-muted-foreground">
                          <Search className="h-4 w-4" />
                          Search product by name or category…
                        </span>
                      )}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command
                      filter={(value, search) => {
                        // value is what we set on each CommandItem (name + category + sku)
                        return value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0;
                      }}
                    >
                      <CommandInput placeholder="Type a product or category…" />
                      <CommandList>
                        <CommandEmpty>No products match your search.</CommandEmpty>
                        {productsByCategory.map(([category, list]) => (
                          <CommandGroup key={category} heading={category}>
                            {list.map((p) => (
                              <CommandItem
                                key={p.id}
                                value={`${p.name} ${category} ${p.sku ?? ""}`}
                                onSelect={() => {
                                  setProductId(p.id);
                                  setProductPickerOpen(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-4 w-4",
                                    productId === p.id ? "opacity-100" : "opacity-0",
                                  )}
                                />
                                <span className="flex-1 truncate">{p.name}</span>
                                <span className="ml-2 text-xs text-muted-foreground">
                                  stock: {p.stock}
                                </span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        ))}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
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
                  <Label htmlFor="unit_price">Unit price ({symbol})</Label>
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
              <div>
                <Label htmlFor="sold_at">Sale date (optional)</Label>
                <Input
                  id="sold_at"
                  name="sold_at"
                  type="date"
                  value={soldAt}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setSoldAt(e.target.value)}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Leave empty to use today. Pick a past date to backdate a sale.
                </p>
              </div>
              <DialogFooter>
                <Button type="submit">Record sale</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        </div>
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
                  <th className="px-4 py-3 w-10">
                    <Checkbox checked={sel.allSelected} onCheckedChange={() => sel.toggleAll()} aria-label="Select all sales" />
                  </th>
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
                  <tr key={s.id} className={`border-b last:border-0 hover:bg-muted/30 ${sel.isSelected(s.id) ? "bg-muted/40" : ""}`}>
                    <td className="px-4 py-3">
                      <Checkbox checked={sel.isSelected(s.id)} onCheckedChange={() => sel.toggle(s.id)} aria-label="Select sale" />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(s.sold_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 font-medium">{s.products?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{s.customers?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-right">{s.quantity}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {format(Number(s.total))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => onDelete(s.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t bg-muted/40">
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-sm font-semibold">Total</td>
                  <td className="px-4 py-3 text-right text-sm font-semibold">
                    {items.reduce((n, s) => n + Number(s.quantity || 0), 0)}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-bold">
                    {format(items.reduce((sum, s) => sum + Number(s.total || 0), 0))}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
