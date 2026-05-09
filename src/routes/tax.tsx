import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Calculator, FileDown, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useCurrency } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/tax")({
  head: () => ({
    meta: [
      { title: "Tax Calculator — Track Sales AI" },
      {
        name: "description",
        content:
          "Estimate your business tax based on revenue, expenses, and tax rate. Export to PDF or CSV.",
      },
    ],
  }),
  component: () => (
    <AppShell>
      <TaxCalculator />
    </AppShell>
  ),
});

type Period = "this_month" | "last_month" | "this_quarter" | "ytd" | "last_year" | "custom";

function periodRange(p: Period, fromStr: string, toStr: string): { from: Date; to: Date; label: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  let from = new Date(y, m, 1);
  let to = new Date(y, m + 1, 0, 23, 59, 59);
  let label = "This month";
  if (p === "last_month") {
    from = new Date(y, m - 1, 1);
    to = new Date(y, m, 0, 23, 59, 59);
    label = "Last month";
  } else if (p === "this_quarter") {
    const qStart = Math.floor(m / 3) * 3;
    from = new Date(y, qStart, 1);
    to = new Date(y, qStart + 3, 0, 23, 59, 59);
    label = "This quarter";
  } else if (p === "ytd") {
    from = new Date(y, 0, 1);
    to = now;
    label = `Year to date ${y}`;
  } else if (p === "last_year") {
    from = new Date(y - 1, 0, 1);
    to = new Date(y - 1, 11, 31, 23, 59, 59);
    label = `Year ${y - 1}`;
  } else if (p === "custom") {
    if (fromStr) from = new Date(fromStr);
    if (toStr) {
      to = new Date(toStr);
      to.setHours(23, 59, 59);
    }
    label = `${from.toLocaleDateString()} – ${to.toLocaleDateString()}`;
  }
  return { from, to, label };
}

function TaxCalculator() {
  const { user } = useAuth();
  const { profile } = useProfile();
  const { format, symbol } = useCurrency();

  const [period, setPeriod] = useState<Period>("this_month");
  const [fromStr, setFromStr] = useState("");
  const [toStr, setToStr] = useState("");
  const [taxRate, setTaxRate] = useState<number>(7.5); // VAT-like default (NG)
  const [incomeTaxRate, setIncomeTaxRate] = useState<number>(20);
  const [allowance, setAllowance] = useState<number>(0);

  const [revenue, setRevenue] = useState(0);
  const [expenses, setExpenses] = useState(0);
  const [salesCount, setSalesCount] = useState(0);
  const [expenseCount, setExpenseCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const range = useMemo(() => periodRange(period, fromStr, toStr), [period, fromStr, toStr]);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const fromIso = range.from.toISOString();
    const toIso = range.to.toISOString();
    const [salesRes, expRes] = await Promise.all([
      supabase
        .from("sales")
        .select("total")
        .eq("user_id", user.id)
        .eq("status", "completed")
        .gte("sold_at", fromIso)
        .lte("sold_at", toIso),
      supabase
        .from("expenses")
        .select("amount")
        .eq("user_id", user.id)
        .gte("spent_at", fromIso)
        .lte("spent_at", toIso),
    ]);
    if (salesRes.error) toast.error(salesRes.error.message);
    if (expRes.error) toast.error(expRes.error.message);
    const rev = (salesRes.data ?? []).reduce((s, r: any) => s + Number(r.total || 0), 0);
    const exp = (expRes.data ?? []).reduce((s, r: any) => s + Number(r.amount || 0), 0);
    setRevenue(rev);
    setExpenses(exp);
    setSalesCount(salesRes.data?.length ?? 0);
    setExpenseCount(expRes.data?.length ?? 0);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, period, fromStr, toStr]);

  const profit = revenue - expenses;
  const taxable = Math.max(0, profit - allowance);
  const incomeTax = taxable * (incomeTaxRate / 100);
  const salesTax = revenue * (taxRate / 100);
  const totalTax = incomeTax + salesTax;
  const netAfterTax = profit - incomeTax;

  const summaryRows: Array<[string, string]> = [
    ["Period", range.label],
    ["Sales transactions", String(salesCount)],
    ["Expense entries", String(expenseCount)],
    ["Total revenue", format(revenue)],
    ["Total expenses", format(expenses)],
    ["Gross profit", format(profit)],
    ["Allowance / deductions", format(allowance)],
    ["Taxable income", format(taxable)],
    [`Sales tax (${taxRate}% of revenue)`, format(salesTax)],
    [`Income tax (${incomeTaxRate}% of taxable)`, format(incomeTax)],
    ["Total estimated tax", format(totalTax)],
    ["Net profit after income tax", format(netAfterTax)],
  ];

  const exportPDF = () => {
    const doc = new jsPDF();
    const business = profile?.business_name || profile?.full_name || "Your Business";
    doc.setFontSize(18);
    doc.text("Tax Filing Estimate", 14, 18);
    doc.setFontSize(11);
    doc.text(business, 14, 26);
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text(`Generated ${new Date().toLocaleString()}`, 14, 32);
    doc.setTextColor(0);

    autoTable(doc, {
      startY: 38,
      head: [["Item", "Value"]],
      body: summaryRows,
      styles: { fontSize: 10 },
      headStyles: { fillColor: [234, 88, 12] },
    });

    const finalY = (doc as any).lastAutoTable?.finalY ?? 80;
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(
      "Disclaimer: This is an estimate for planning purposes. Consult a licensed tax advisor for filing.",
      14,
      finalY + 10,
      { maxWidth: 180 },
    );

    doc.save(`tax-estimate-${range.from.toISOString().slice(0, 10)}_${range.to.toISOString().slice(0, 10)}.pdf`);
    toast.success("PDF downloaded");
  };

  const exportCSV = () => {
    const rows = [["Item", "Value"], ...summaryRows];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tax-estimate-${range.from.toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV downloaded");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Calculator className="h-6 w-6 text-primary" /> Tax Calculator
          </h1>
          <p className="text-sm text-muted-foreground">
            Estimate the tax you may owe based on your sales and expenses.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCSV}>
            <FileSpreadsheet className="mr-2 h-4 w-4" /> CSV
          </Button>
          <Button onClick={exportPDF} className="bg-orange-600 hover:bg-orange-700 text-white">
            <FileDown className="mr-2 h-4 w-4" /> Export PDF
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Settings</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <Label>Period</Label>
            <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="this_month">This month</SelectItem>
                <SelectItem value="last_month">Last month</SelectItem>
                <SelectItem value="this_quarter">This quarter</SelectItem>
                <SelectItem value="ytd">Year to date</SelectItem>
                <SelectItem value="last_year">Last year</SelectItem>
                <SelectItem value="custom">Custom range</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {period === "custom" && (
            <>
              <div className="space-y-2">
                <Label>From</Label>
                <Input type="date" value={fromStr} onChange={(e) => setFromStr(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>To</Label>
                <Input type="date" value={toStr} onChange={(e) => setToStr(e.target.value)} />
              </div>
            </>
          )}
          <div className="space-y-2">
            <Label>Sales tax / VAT rate (%)</Label>
            <Input
              type="number"
              step="0.01"
              value={taxRate}
              onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
            />
          </div>
          <div className="space-y-2">
            <Label>Income tax rate (%)</Label>
            <Input
              type="number"
              step="0.01"
              value={incomeTaxRate}
              onChange={(e) => setIncomeTaxRate(Number(e.target.value) || 0)}
            />
          </div>
          <div className="space-y-2">
            <Label>Allowance / deductions ({symbol})</Label>
            <Input
              type="number"
              step="0.01"
              value={allowance}
              onChange={(e) => setAllowance(Number(e.target.value) || 0)}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Revenue</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{format(revenue)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Expenses</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{format(expenses)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Taxable Income</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{format(taxable)}</p></CardContent>
        </Card>
        <Card className="border-orange-500/40">
          <CardHeader className="pb-2"><CardTitle className="text-xs text-orange-600">Total Estimated Tax</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold text-orange-600">{format(totalTax)}</p></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{loading ? "Calculating…" : "Breakdown"}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summaryRows.map(([k, v]) => (
                <TableRow key={k}>
                  <TableCell>{k}</TableCell>
                  <TableCell className="text-right font-medium">{v}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-4 text-xs text-muted-foreground">
            This is an estimate to help you plan. Actual tax owed depends on your jurisdiction, deductions, and filing status. Consult a licensed tax advisor before filing.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
