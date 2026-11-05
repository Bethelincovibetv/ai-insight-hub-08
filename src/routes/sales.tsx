import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Trash2,
  Check,
  ChevronsUpDown,
  Search,
  Download,
  MoreVertical,
  Eye,
  Copy,
  Receipt as ReceiptIcon,
  DollarSign,
  TrendingUp,
  Package,
  Users,
  Calendar,
  Filter,
  X,
  ArrowUpDown,
  Sparkles,
  Layers,
} from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { BulkActionBar } from "@/components/BulkActionBar";
import { ExportRecordsDialog } from "@/components/ExportRecordsDialog";
import { useSelection } from "@/hooks/useSelection";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { useCurrency } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  head: () => ({
    meta: [
      { title: "Sales Management | Track Sales AI" },
      {
        name: "description",
        content: "Track customer sales, revenue, invoices, and stock deductions with live analytics.",
      },
    ],
  }),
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
  products: { name: string; category?: string | null; sku?: string | null } | null;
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
  const [loading, setLoading] = useState(true);

  // Dialog states
  const [open, setOpen] = useState(false);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [productId, setProductId] = useState<string>("");
  const [customerId, setCustomerId] = useState<string>("none");
  const [quantity, setQuantity] = useState<number>(1);
  const [unitPrice, setUnitPrice] = useState<number>(0);
  const [soldAt, setSoldAt] = useState<string>("");

  // Details & Delete modal states
  const [viewingSale, setViewingSale] = useState<Sale | null>(null);
  const [saleToDelete, setSaleToDelete] = useState<Sale | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [customerFilter, setCustomerFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [customMonth, setCustomMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [sortBy, setSortBy] = useState<string>("date-desc");

  const load = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [s, p, c] = await Promise.all([
        supabase
          .from("sales")
          .select("id, quantity, unit_price, total, sold_at, status, customers(name), products(name, category, sku)")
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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user, ownerId]);

  useEffect(() => {
    const prod = products.find((p) => p.id === productId);
    if (prod) {
      setUnitPrice(Number(prod.price));
    }
  }, [productId, products]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category?.trim()) set.add(p.category.trim());
    }
    return Array.from(set).sort();
  }, [products]);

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

    const parsed = schema.safeParse({
      customer_id: customerId === "none" ? null : customerId,
      product_id: productId,
      quantity,
      unit_price: unitPrice,
    });

    if (!parsed.success) {
      toast.error("Please pick a product and enter valid quantity & price");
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
      ...(soldAt ? { sold_at: new Date(`${soldAt}T12:00:00`).toISOString() } : {}),
    };

    const { error } = await supabase.from("sales").insert(insertPayload);
    if (error) {
      toast.error(error.message);
      return;
    }

    // Decrement stock
    const prod = products.find((p) => p.id === parsed.data.product_id);
    if (prod) {
      await supabase
        .from("products")
        .update({ stock: Math.max(0, prod.stock - parsed.data.quantity) })
        .eq("id", prod.id);
    }

    toast.success("Sale recorded successfully");
    setOpen(false);
    setProductId("");
    setCustomerId("none");
    setQuantity(1);
    setUnitPrice(0);
    setSoldAt("");
    load();
  };

  const confirmDelete = async () => {
    if (!saleToDelete) return;
    const { error } = await supabase.from("sales").delete().eq("id", saleToDelete.id);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Sale deleted");
      setSaleToDelete(null);
      load();
    }
  };

  // Filtered and sorted items
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();

    return items
      .filter((s) => {
        // Search query
        if (q) {
          const prodName = (s.products?.name ?? "").toLowerCase();
          const custName = (s.customers?.name ?? "").toLowerCase();
          const catName = (s.products?.category ?? "").toLowerCase();
          const sku = (s.products?.sku ?? "").toLowerCase();
          if (
            !prodName.includes(q) &&
            !custName.includes(q) &&
            !catName.includes(q) &&
            !sku.includes(q)
          ) {
            return false;
          }
        }

        // Category filter
        if (categoryFilter !== "all") {
          const cat = s.products?.category?.trim() || "Uncategorized";
          if (cat !== categoryFilter) return false;
        }

        // Customer filter
        if (customerFilter !== "all") {
          if (customerFilter === "none" && s.customers) return false;
          if (customerFilter !== "none" && s.customers?.name !== customerFilter) return false;
        }

        // Date filter
        if (dateFilter !== "all") {
          const saleDate = new Date(s.sold_at);
          if (dateFilter === "today") {
            const todayStr = now.toISOString().slice(0, 10);
            if (saleDate.toISOString().slice(0, 10) !== todayStr) return false;
          } else if (dateFilter === "this-week") {
            const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            if (saleDate < weekAgo) return false;
          } else if (dateFilter === "this-month") {
            const currentMonthStr = now.toISOString().slice(0, 7);
            if (saleDate.toISOString().slice(0, 7) !== currentMonthStr) return false;
          } else if (dateFilter === "custom-month") {
            if (saleDate.toISOString().slice(0, 7) !== customMonth) return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "date-desc") {
          return new Date(b.sold_at).getTime() - new Date(a.sold_at).getTime();
        }
        if (sortBy === "date-asc") {
          return new Date(a.sold_at).getTime() - new Date(b.sold_at).getTime();
        }
        if (sortBy === "total-desc") {
          return Number(b.total) - Number(a.total);
        }
        if (sortBy === "total-asc") {
          return Number(a.total) - Number(b.total);
        }
        if (sortBy === "qty-desc") {
          return Number(b.quantity) - Number(a.quantity);
        }
        return 0;
      });
  }, [items, searchQuery, categoryFilter, customerFilter, dateFilter, customMonth, sortBy]);

  const sel = useSelection(filteredItems.map((i) => i.id));

  const bulkDelete = async () => {
    if (!confirm(`Are you sure you want to delete ${sel.count} selected sale(s)?`)) return;
    const { error } = await supabase.from("sales").delete().in("id", sel.ids);
    if (error) return toast.error(error.message);
    toast.success(`${sel.count} sale(s) deleted`);
    sel.clear();
    load();
  };

  // Metrics
  const metrics = useMemo(() => {
    const totalRev = filteredItems.reduce((sum, s) => sum + Number(s.total || 0), 0);
    const totalUnits = filteredItems.reduce((sum, s) => sum + Number(s.quantity || 0), 0);
    const avgOrderValue = filteredItems.length > 0 ? totalRev / filteredItems.length : 0;
    const uniqueProducts = new Set(filteredItems.map((s) => s.products?.name).filter(Boolean)).size;

    return { totalRev, totalUnits, avgOrderValue, uniqueProducts };
  }, [filteredItems]);

  const csvEscape = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const onExportCSV = () => {
    const rows = filteredItems;
    if (rows.length === 0) {
      toast.error("No sales to export in current view");
      return;
    }
    const header = ["Date", "Product", "Category", "Customer", "Quantity", "Unit price", "Total", "Status"];
    const body = rows.map((s) =>
      [
        new Date(s.sold_at).toISOString(),
        s.products?.name ?? "",
        s.products?.category ?? "",
        s.customers?.name ?? "Walk-in Customer",
        s.quantity,
        s.unit_price,
        s.total,
        s.status,
      ]
        .map(csvEscape)
        .join(","),
    );
    const total = rows.reduce((sum, r) => sum + Number(r.total || 0), 0);
    const csv = [header.join(","), ...body, "", `Total,,,,,${total},`].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sales-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} sales to CSV`);
  };

  const copySaleSummary = (sale: Sale) => {
    const text = `Sale Record
Product: ${sale.products?.name ?? "Product"}
Quantity: ${sale.quantity}
Unit Price: ${format(Number(sale.unit_price))}
Total: ${format(Number(sale.total))}
Customer: ${sale.customers?.name ?? "Walk-in"}
Date: ${new Date(sale.sold_at).toLocaleDateString()}`;
    navigator.clipboard.writeText(text);
    toast.success("Sale details copied to clipboard");
  };

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    categoryFilter !== "all" ||
    customerFilter !== "all" ||
    dateFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setCategoryFilter("all");
    setCustomerFilter("all");
    setDateFilter("all");
    setSortBy("date-desc");
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Sales</h1>
            <Badge variant="secondary" className="rounded-full font-semibold">
              {filteredItems.length} {filteredItems.length === 1 ? "record" : "records"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage transactions, revenue flow, and customer purchase records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ExportRecordsDialog
            rows={items}
            name="sales"
            getDate={(s) => s.sold_at}
            header={["Date", "Product", "Category", "Customer", "Quantity", "Unit price", "Total", "Status"]}
            toRow={(s) => [
              new Date(s.sold_at).toLocaleDateString(),
              s.products?.name ?? "",
              s.products?.category ?? "",
              s.customers?.name ?? "Walk-in Customer",
              s.quantity,
              s.unit_price,
              s.total,
              s.status,
            ]}
            totalOf={(s) => Number(s.total)}
          />
          <Button variant="outline" size="sm" onClick={onExportCSV} className="h-9 gap-1.5 shadow-2xs">
            <Download className="h-4 w-4 text-muted-foreground" />
            <span className="hidden sm:inline">Export current view</span>
          </Button>

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button
                disabled={products.length === 0}
                className="h-9 gap-1.5 bg-primary font-semibold text-primary-foreground shadow-sm transition-transform active:scale-95"
              >
                <Plus className="h-4 w-4" />
                <span>New Sale</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                  Record a Sale
                </DialogTitle>
              </DialogHeader>

              <form onSubmit={onSubmit} className="space-y-4 pt-2">
                {/* Product Selection */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Product *
                  </Label>
                  <Popover open={productPickerOpen} onOpenChange={setProductPickerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={productPickerOpen}
                        className="w-full justify-between font-normal text-left h-10"
                      >
                        {selectedProduct ? (
                          <div className="flex items-center gap-2 truncate">
                            <span className="font-medium truncate">{selectedProduct.name}</span>
                            {selectedProduct.category && (
                              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                                {selectedProduct.category}
                              </Badge>
                            )}
                          </div>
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
                          return value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0;
                        }}
                      >
                        <CommandInput placeholder="Type product name, category, or SKU…" />
                        <CommandList className="max-h-56">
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
                                  className="flex items-center justify-between"
                                >
                                  <div className="flex items-center gap-2 truncate">
                                    <Check
                                      className={cn(
                                        "h-4 w-4",
                                        productId === p.id ? "opacity-100 text-primary" : "opacity-0",
                                      )}
                                    />
                                    <span className="truncate">{p.name}</span>
                                  </div>
                                  <span className="text-xs text-muted-foreground">
                                    stock: <b className={p.stock < 5 ? "text-amber-500" : ""}>{p.stock}</b>
                                  </span>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          ))}
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>

                  {selectedProduct && (
                    <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
                      <span>Available stock: <b>{selectedProduct.stock}</b></span>
                      <span>Default price: <b>{format(selectedProduct.price)}</b></span>
                    </div>
                  )}
                </div>

                {/* Customer Selection */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Customer (Optional)
                  </Label>
                  <Select value={customerId} onValueChange={setCustomerId}>
                    <SelectTrigger className="h-10">
                      <SelectValue placeholder="Select or leave as Walk-in" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— Walk-in Customer (None) —</SelectItem>
                      {customers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Quantity & Unit Price */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="quantity" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Quantity *
                    </Label>
                    <Input
                      id="quantity"
                      type="number"
                      min={1}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                      required
                      className="h-10 font-medium"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="unit_price" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Unit price ({symbol}) *
                    </Label>
                    <Input
                      id="unit_price"
                      type="number"
                      step="0.01"
                      min={0}
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(Math.max(0, Number(e.target.value) || 0))}
                      required
                      className="h-10 font-medium"
                    />
                  </div>
                </div>

                {/* Calculated Total Live Preview */}
                <div className="rounded-xl border bg-muted/40 p-3 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground font-medium">Calculated Subtotal:</span>
                  <span className="text-base font-bold text-primary">
                    {format(quantity * unitPrice)}
                  </span>
                </div>

                {/* Date Selection */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="sold_at" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Sale Date
                    </Label>
                    {soldAt && (
                      <button
                        type="button"
                        onClick={() => setSoldAt("")}
                        className="text-[11px] text-primary hover:underline"
                      >
                        Reset to Today
                      </button>
                    )}
                  </div>
                  <Input
                    id="sold_at"
                    type="date"
                    value={soldAt}
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setSoldAt(e.target.value)}
                    className="h-10"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Leave blank to timestamp as right now.
                  </p>
                </div>

                <DialogFooter className="gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" className="font-semibold">
                    Record Sale
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 3D KPI Metrics Banner */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:gap-4">
        <Card className="border shadow-2xs relative overflow-hidden">
          <div className="absolute right-0 top-0 h-16 w-16 bg-primary/5 rounded-bl-full pointer-events-none" />
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground mb-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider">Revenue</span>
              <DollarSign className="h-4 w-4 text-primary" />
            </div>
            <div className="text-xl font-bold tracking-tight md:text-2xl text-foreground">
              {format(metrics.totalRev)}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Total in filtered view</p>
          </CardContent>
        </Card>

        <Card className="border shadow-2xs relative overflow-hidden">
          <div className="absolute right-0 top-0 h-16 w-16 bg-emerald-500/5 rounded-bl-full pointer-events-none" />
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground mb-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider">Units Sold</span>
              <Package className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-xl font-bold tracking-tight md:text-2xl text-foreground">
              {metrics.totalUnits}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Items dispensed</p>
          </CardContent>
        </Card>

        <Card className="border shadow-2xs relative overflow-hidden">
          <div className="absolute right-0 top-0 h-16 w-16 bg-blue-500/5 rounded-bl-full pointer-events-none" />
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground mb-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider">Avg Order</span>
              <TrendingUp className="h-4 w-4 text-blue-600" />
            </div>
            <div className="text-xl font-bold tracking-tight md:text-2xl text-foreground">
              {format(metrics.avgOrderValue)}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Average sale value</p>
          </CardContent>
        </Card>

        <Card className="border shadow-2xs relative overflow-hidden">
          <div className="absolute right-0 top-0 h-16 w-16 bg-purple-500/5 rounded-bl-full pointer-events-none" />
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground mb-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider">Products</span>
              <Layers className="h-4 w-4 text-purple-600" />
            </div>
            <div className="text-xl font-bold tracking-tight md:text-2xl text-foreground">
              {metrics.uniqueProducts}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Distinct items sold</p>
          </CardContent>
        </Card>
      </div>

      {/* Search & Filter Toolbar */}
      <Card className="p-3.5 shadow-2xs border bg-card/70 backdrop-blur-xs">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by product, category, customer, or SKU…"
              className="h-9 pl-9 pr-8 text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Date filter */}
            <Select value={dateFilter} onValueChange={setDateFilter}>
              <SelectTrigger className="h-9 w-[130px] text-xs">
                <Calendar className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
                <SelectValue placeholder="Date" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Dates</SelectItem>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="this-week">Past 7 Days</SelectItem>
                <SelectItem value="this-month">This Month</SelectItem>
                <SelectItem value="custom-month">Pick Month</SelectItem>
              </SelectContent>
            </Select>

            {dateFilter === "custom-month" && (
              <Input
                type="month"
                value={customMonth}
                onChange={(e) => setCustomMonth(e.target.value)}
                className="h-9 w-[140px] text-xs"
              />
            )}

            {/* Category Filter */}
            {categories.length > 0 && (
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="h-9 w-[140px] text-xs">
                  <Filter className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                  <SelectItem value="Uncategorized">Uncategorized</SelectItem>
                </SelectContent>
              </Select>
            )}

            {/* Sort Filter */}
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="h-9 w-[135px] text-xs">
                <ArrowUpDown className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date-desc">Newest First</SelectItem>
                <SelectItem value="date-asc">Oldest First</SelectItem>
                <SelectItem value="total-desc">Highest Amount</SelectItem>
                <SelectItem value="total-asc">Lowest Amount</SelectItem>
                <SelectItem value="qty-desc">Most Quantity</SelectItem>
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Bulk Action Bar when items selected */}
      {sel.count > 0 && (
        <BulkActionBar
          count={sel.count}
          onClear={() => sel.clear()}
          onDelete={bulkDelete}
          label="sale"
        />
      )}

      {/* Sales Content: Mobile Cards + Desktop Table */}
      {loading ? (
        <div className="flex h-48 items-center justify-center rounded-2xl border bg-card">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card/60 p-12 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-muted text-muted-foreground mb-3">
            <TrendingUp className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-foreground">
            {hasActiveFilters ? "No matching sales found" : "No sales recorded yet"}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
            {hasActiveFilters
              ? "Try adjusting your search query, date range, or category filter."
              : products.length === 0
                ? "Add your first product to start logging customer sales."
                : "Tap 'New Sale' to record transactions and track your incoming revenue."}
          </p>
          {hasActiveFilters ? (
            <Button variant="outline" size="sm" onClick={clearFilters} className="mt-4">
              Clear Filters
            </Button>
          ) : (
            products.length > 0 && (
              <Button size="sm" onClick={() => setOpen(true)} className="mt-4">
                <Plus className="mr-1.5 h-4 w-4" /> Record First Sale
              </Button>
            )
          )}
        </div>
      ) : (
        <>
          {/* Mobile View: High Quality Responsive Cards (< md) */}
          <div className="space-y-3 md:hidden">
            <div className="flex items-center justify-between px-1 text-xs text-muted-foreground font-medium">
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={sel.allSelected}
                  onCheckedChange={() => sel.toggleAll()}
                  aria-label="Select all sales"
                />
                <span>Select all ({filteredItems.length})</span>
              </label>
            </div>

            {filteredItems.map((sale) => (
              <div
                key={sale.id}
                className={cn(
                  "relative rounded-2xl border bg-card p-4 transition-all duration-200 shadow-2xs",
                  sel.isSelected(sale.id) ? "border-primary/50 bg-primary/5" : "hover:border-border",
                )}
              >
                {/* Header row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Checkbox
                      checked={sel.isSelected(sale.id)}
                      onCheckedChange={() => sel.toggle(sale.id)}
                      aria-label="Select sale"
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <h4 className="font-semibold text-foreground text-sm truncate">
                        {sale.products?.name ?? "Unknown Product"}
                      </h4>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                        <span>{new Date(sale.sold_at).toLocaleDateString()}</span>
                        {sale.products?.category && (
                          <Badge variant="secondary" className="px-1.5 py-0 text-[10px] font-normal">
                            {sale.products.category}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Protected Options Dropdown Menu */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                        aria-label="Sale options"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuLabel className="text-xs">Sale Options</DropdownMenuLabel>
                      <DropdownMenuItem onClick={() => setViewingSale(sale)}>
                        <Eye className="mr-2 h-4 w-4 text-muted-foreground" /> View Receipt Details
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => copySaleSummary(sale)}>
                        <Copy className="mr-2 h-4 w-4 text-muted-foreground" /> Copy Summary
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:bg-destructive/10 focus:text-destructive font-medium"
                        onClick={() => setSaleToDelete(sale)}
                      >
                        <Trash2 className="mr-2 h-4 w-4" /> Delete Sale
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Footer details row */}
                <div className="mt-3 flex items-center justify-between border-t pt-2.5 text-xs">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Users className="h-3.5 w-3.5" />
                    <span className="truncate max-w-[140px]">
                      {sale.customers?.name ?? "Walk-in"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {sale.quantity} × {format(Number(sale.unit_price))}
                    </span>
                    <span className="text-sm font-bold text-foreground">
                      {format(Number(sale.total))}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className="hidden md:block overflow-hidden rounded-2xl border bg-card shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs uppercase font-semibold text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3.5 w-10">
                      <Checkbox
                        checked={sel.allSelected}
                        onCheckedChange={() => sel.toggleAll()}
                        aria-label="Select all sales"
                      />
                    </th>
                    <th className="px-4 py-3.5">Date</th>
                    <th className="px-4 py-3.5">Product</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Customer</th>
                    <th className="px-4 py-3.5 text-right">Unit Price</th>
                    <th className="px-4 py-3.5 text-right">Qty</th>
                    <th className="px-4 py-3.5 text-right">Total Amount</th>
                    <th className="px-4 py-3.5 text-center w-16">Options</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredItems.map((sale) => (
                    <tr
                      key={sale.id}
                      className={cn(
                        "transition-colors hover:bg-muted/30",
                        sel.isSelected(sale.id) && "bg-primary/5",
                      )}
                    >
                      <td className="px-4 py-3.5">
                        <Checkbox
                          checked={sel.isSelected(sale.id)}
                          onCheckedChange={() => sel.toggle(sale.id)}
                          aria-label="Select sale"
                        />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-muted-foreground font-medium text-xs">
                        {new Date(sale.sold_at).toLocaleDateString(undefined, {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-foreground">
                        <div className="flex items-center gap-2">
                          <span>{sale.products?.name ?? "—"}</span>
                          {sale.products?.sku && (
                            <span className="text-[10px] text-muted-foreground font-mono">
                              ({sale.products.sku})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {sale.products?.category ? (
                          <Badge variant="secondary" className="font-normal text-xs">
                            {sale.products.category}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-muted-foreground">
                        {sale.customers?.name ? (
                          <span className="font-medium text-foreground">{sale.customers.name}</span>
                        ) : (
                          <span className="text-muted-foreground/70">Walk-in</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap text-muted-foreground">
                        {format(Number(sale.unit_price))}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-semibold">
                          {sale.quantity}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap font-bold text-foreground text-sm">
                        {format(Number(sale.total))}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {/* Protected Dropdown Menu */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuLabel className="text-xs">Sale Options</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => setViewingSale(sale)}>
                              <Eye className="mr-2 h-4 w-4 text-muted-foreground" /> View Receipt
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => copySaleSummary(sale)}>
                              <Copy className="mr-2 h-4 w-4 text-muted-foreground" /> Copy Details
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:bg-destructive/10 focus:text-destructive font-medium"
                              onClick={() => setSaleToDelete(sale)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" /> Delete Sale
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t bg-muted/40 font-semibold">
                  <tr>
                    <td colSpan={6} className="px-4 py-3.5 text-sm">
                      Total ({filteredItems.length} records)
                    </td>
                    <td className="px-4 py-3.5 text-right text-sm">
                      {filteredItems.reduce((n, s) => n + Number(s.quantity || 0), 0)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-base font-bold text-primary">
                      {format(filteredItems.reduce((sum, s) => sum + Number(s.total || 0), 0))}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Sale Details / Receipt Modal */}
      {viewingSale && (
        <Dialog open={!!viewingSale} onOpenChange={(v) => !v && setViewingSale(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg">
                <ReceiptIcon className="h-5 w-5 text-primary" />
                Sale Receipt Breakdown
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              <div className="rounded-2xl border bg-muted/30 p-4 space-y-3">
                <div className="flex items-center justify-between border-b pb-2 text-xs">
                  <span className="text-muted-foreground">Transaction Date</span>
                  <span className="font-semibold text-foreground">
                    {new Date(viewingSale.sold_at).toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center justify-between border-b pb-2 text-xs">
                  <span className="text-muted-foreground">Customer</span>
                  <span className="font-semibold text-foreground">
                    {viewingSale.customers?.name ?? "Walk-in Customer"}
                  </span>
                </div>

                <div className="flex items-center justify-between border-b pb-2 text-xs">
                  <span className="text-muted-foreground">Product</span>
                  <span className="font-semibold text-foreground">
                    {viewingSale.products?.name ?? "—"}
                  </span>
                </div>

                {viewingSale.products?.category && (
                  <div className="flex items-center justify-between border-b pb-2 text-xs">
                    <span className="text-muted-foreground">Category</span>
                    <Badge variant="secondary" className="text-[11px]">
                      {viewingSale.products.category}
                    </Badge>
                  </div>
                )}

                <div className="flex items-center justify-between border-b pb-2 text-xs">
                  <span className="text-muted-foreground">Quantity × Unit Price</span>
                  <span className="font-medium text-foreground">
                    {viewingSale.quantity} × {format(Number(viewingSale.unit_price))}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1 text-sm font-bold">
                  <span>Grand Total</span>
                  <span className="text-primary text-base">
                    {format(Number(viewingSale.total))}
                  </span>
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => copySaleSummary(viewingSale)}
                  className="gap-1.5"
                >
                  <Copy className="h-4 w-4" /> Copy Receipt
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setViewingSale(null)}
                >
                  Done
                </Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Alert Dialog (Protected Action) */}
      <AlertDialog open={!!saleToDelete} onOpenChange={(v) => !v && setSaleToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              Confirm Sale Deletion
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2 pt-2 text-sm text-muted-foreground">
              <p>
                Are you sure you want to delete this sale record?
              </p>
              {saleToDelete && (
                <div className="rounded-xl border bg-muted/40 p-3 text-xs text-foreground font-medium">
                  <div>Product: <b>{saleToDelete.products?.name ?? "Sale Item"}</b></div>
                  <div>Quantity: <b>{saleToDelete.quantity}</b></div>
                  <div>Total: <b>{format(Number(saleToDelete.total))}</b></div>
                </div>
              )}
              <p className="text-xs text-destructive/80">
                This action is permanent and cannot be undone.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Sale
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
