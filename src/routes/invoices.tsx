import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Trash2, Download, Printer, Check, ChevronsUpDown } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { useCurrency } from "@/lib/currency";
import { toast } from "sonner";
import { generateInvoicePdf, printInvoicePdf, type InvoicePdfData } from "@/lib/invoicePdf";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/invoices")({
  component: () => (
    <AppShell>
      <Invoices />
    </AppShell>
  ),
});

interface Invoice {
  id: string;
  invoice_number: string;
  customer_id: string | null;
  status: string;
  issue_date: string;
  due_date: string | null;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  notes: string | null;
  user_id: string;
}
interface Item {
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
}
interface Customer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
}

function Invoices() {
  const { user } = useAuth();
  const _access = useAccess();
  const ownerId: string = _access.effectiveOwnerId ?? user?.id ?? "";
  const { symbol, format } = useCurrency();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([{ description: "", quantity: 1, unit_price: 0, total: 0 }]);
  const [customerId, setCustomerId] = useState("");
  const [custOpen, setCustOpen] = useState(false);
  const [tax, setTax] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("draft");

  const load = async () => {
    if (!user) return;
    const [{ data: invs }, { data: cs }] = await Promise.all([
      supabase.from("invoices").select("*").order("created_at", { ascending: false }),
      supabase.from("customers").select("id,name,email,phone,company"),
    ]);
    setInvoices((invs as Invoice[]) ?? []);
    setCustomers((cs as Customer[]) ?? []);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const subtotal = items.reduce((s, i) => s + Number(i.total || 0), 0);
  const total = Math.max(0, subtotal + Number(tax || 0) - Number(discount || 0));

  const updateItem = (idx: number, patch: Partial<Item>) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        next.total = Number(next.quantity || 0) * Number(next.unit_price || 0);
        return next;
      }),
    );
  };

  const reset = () => {
    setItems([{ description: "", quantity: 1, unit_price: 0, total: 0 }]);
    setCustomerId("");
    setTax(0);
    setDiscount(0);
    setDueDate("");
    setNotes("");
    setStatus("draft");
  };

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!customerId) return toast.error("Select a customer");
    if (items.some((i) => !i.description.trim())) return toast.error("Fill all item descriptions");

    const number = `INV-${Date.now().toString().slice(-6)}`;
    const { data: inv, error } = await supabase
      .from("invoices")
      .insert({
        user_id: ownerId,
        customer_id: customerId,
        invoice_number: number,
        status,
        issue_date: new Date().toISOString().slice(0, 10),
        due_date: dueDate || null,
        subtotal,
        tax,
        discount,
        total,
        notes,
      })
      .select()
      .single();
    if (error || !inv) return toast.error(error?.message ?? "Failed");

    const { error: e2 } = await supabase.from("invoice_items").insert(
      items.map((i) => ({
        invoice_id: inv.id,
        description: i.description,
        quantity: i.quantity,
        unit_price: i.unit_price,
        total: i.total,
      })),
    );
    if (e2) return toast.error(e2.message);
    toast.success("Invoice created");
    setOpen(false);
    reset();
    load();
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete invoice?")) return;
    await supabase.from("invoices").delete().eq("id", id);
    load();
  };

  const buildPdfData = async (inv: Invoice): Promise<InvoicePdfData> => {
    const [{ data: its }, { data: cust }, { data: profile }] = await Promise.all([
      supabase.from("invoice_items").select("description,quantity,unit_price,total").eq("invoice_id", inv.id),
      inv.customer_id
        ? supabase.from("customers").select("name,email,phone,company").eq("id", inv.customer_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from("profiles").select("business_name,phone,address,avatar_url").eq("id", inv.user_id).maybeSingle(),
    ]);
    return {
      invoiceNumber: inv.invoice_number,
      issueDate: inv.issue_date,
      dueDate: inv.due_date,
      status: inv.status,
      business: {
        name: profile?.business_name ?? "Business",
        email: user?.email ?? null,
        phone: profile?.phone ?? null,
        address: profile?.address ?? null,
        logoUrl: profile?.avatar_url ?? null,
      },
      customer: cust ?? { name: "Customer" },
      items: its ?? [],
      subtotal: inv.subtotal,
      tax: inv.tax,
      discount: inv.discount,
      total: inv.total,
      notes: inv.notes,
      currencySymbol: symbol,
    };
  };

  const downloadPdf = async (inv: Invoice) => generateInvoicePdf(await buildPdfData(inv));
  const printPdf = async (inv: Invoice) => printInvoicePdf(await buildPdfData(inv));

  const statusColor = (s: string) =>
    s === "paid" ? "default" : s === "overdue" ? "destructive" : s === "sent" ? "secondary" : "outline";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Invoices</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-1 h-4 w-4" /> New invoice</Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Create invoice</DialogTitle></DialogHeader>
            <form onSubmit={onCreate} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Customer</Label>
                  <Popover open={custOpen} onOpenChange={setCustOpen}>
                    <PopoverTrigger asChild>
                      <Button type="button" variant="outline" role="combobox" className={cn("w-full justify-between", !customerId && "text-muted-foreground")}>
                        {customerId ? customers.find((c) => c.id === customerId)?.name : "Search customer…"}
                        <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
                      <Command>
                        <CommandInput placeholder="Search by name, email, company…" />
                        <CommandList>
                          <CommandEmpty>No customer found.</CommandEmpty>
                          <CommandGroup>
                            {customers.map((c) => (
                              <CommandItem
                                key={c.id}
                                value={`${c.name} ${c.email ?? ""} ${c.company ?? ""} ${c.phone ?? ""}`}
                                onSelect={() => { setCustomerId(c.id); setCustOpen(false); }}
                              >
                                <Check className={cn("mr-2 h-4 w-4", customerId === c.id ? "opacity-100" : "opacity-0")} />
                                <div className="flex flex-col">
                                  <span>{c.name}</span>
                                  {(c.email || c.company) && <span className="text-xs text-muted-foreground">{c.company ?? c.email}</span>}
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>
                <div>
                  <Label>Status</Label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="sent">Sent</SelectItem>
                      <SelectItem value="paid">Paid</SelectItem>
                      <SelectItem value="overdue">Overdue</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Due date</Label>
                  <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Items</Label>
                {items.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <Input
                      className="col-span-5"
                      placeholder="Description"
                      value={it.description}
                      onChange={(e) => updateItem(idx, { description: e.target.value })}
                    />
                    <Input
                      type="number"
                      className="col-span-2"
                      placeholder="Qty"
                      value={it.quantity}
                      onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                    />
                    <Input
                      type="number"
                      step="0.01"
                      className="col-span-3"
                      placeholder="Unit price"
                      value={it.unit_price}
                      onChange={(e) => updateItem(idx, { unit_price: Number(e.target.value) })}
                    />
                    <div className="col-span-1 flex items-center text-sm">{format(it.total)}</div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="col-span-1"
                      onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setItems((p) => [...p, { description: "", quantity: 1, unit_price: 0, total: 0 }])}
                >
                  <Plus className="mr-1 h-4 w-4" /> Add item
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label>Tax</Label>
                  <Input type="number" step="0.01" value={tax} onChange={(e) => setTax(Number(e.target.value))} />
                </div>
                <div>
                  <Label>Discount</Label>
                  <Input type="number" step="0.01" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} />
                </div>
                <div>
                  <Label>Total</Label>
                  <Input value={format(total)} readOnly />
                </div>
              </div>
              <div>
                <Label>Notes</Label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <Button type="submit" className="w-full">Create invoice</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Number</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Issue</TableHead>
              <TableHead>Due</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No invoices yet.</TableCell></TableRow>
            ) : (
              invoices.map((inv) => {
                const c = customers.find((x) => x.id === inv.customer_id);
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-medium">{inv.invoice_number}</TableCell>
                    <TableCell>{c?.name ?? "—"}</TableCell>
                    <TableCell>{inv.issue_date}</TableCell>
                    <TableCell>{inv.due_date ?? "—"}</TableCell>
                    <TableCell><Badge variant={statusColor(inv.status)}>{inv.status}</Badge></TableCell>
                    <TableCell className="text-right">{format(inv.total)}</TableCell>
                    <TableCell className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => printPdf(inv)} title="Print">
                        <Printer className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => downloadPdf(inv)} title="Download PDF">
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => onDelete(inv.id)} title="Delete">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
