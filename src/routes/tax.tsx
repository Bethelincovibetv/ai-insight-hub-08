import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Calculator, FileDown, FileSpreadsheet, Sparkles, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { useProfile } from "@/hooks/useProfile";
import { useCurrency, type CurrencyCode } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/tax")({
  head: () => ({
    meta: [
      { title: "Tax Calculator — Auto-filing Estimate" },
      { name: "description", content: "Auto-calculate VAT, income tax & PAYE from your sales and expenses. Export to PDF or CSV. AI-assisted." },
    ],
  }),
  component: () => (<AppShell><TaxCalculator /></AppShell>),
});

type Period = "this_month" | "last_month" | "this_quarter" | "ytd" | "last_year" | "custom";

// Region presets keyed by currency
const REGION_PRESETS: Record<string, { name: string; vat: number; income: number; paye: number; note: string }> = {
  NGN: { name: "Nigeria", vat: 7.5, income: 30, paye: 7, note: "VAT 7.5%, CIT 30% (small co. may be 0–20%), PAYE progressive ~7–24%." },
  USD: { name: "United States", vat: 0, income: 21, paye: 15.3, note: "No federal VAT; state sales tax varies. Federal corp 21%, SE/payroll ~15.3%." },
  EUR: { name: "EU (avg)", vat: 21, income: 22, paye: 20, note: "EU VAT averages ~21%; corporate tax varies by country." },
  GBP: { name: "United Kingdom", vat: 20, income: 25, paye: 13.8, note: "VAT 20%, CT 25% (19% small profits), Employer NI ~13.8%." },
  GHS: { name: "Ghana", vat: 15, income: 25, paye: 13, note: "VAT 15%, CIT 25%, PAYE progressive." },
  KES: { name: "Kenya", vat: 16, income: 30, paye: 17.5, note: "VAT 16%, CIT 30%, PAYE progressive." },
  ZAR: { name: "South Africa", vat: 15, income: 27, paye: 18, note: "VAT 15%, CIT 27%, PAYE progressive." },
  CAD: { name: "Canada", vat: 5, income: 15, paye: 11.4, note: "Federal GST 5% (HST/PST extra), Federal CIT 15%, CPP/EI ~11%." },
};

function periodRange(p: Period, fromStr: string, toStr: string) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  let from = new Date(y, m, 1);
  let to = new Date(y, m + 1, 0, 23, 59, 59);
  let label = "This month";
  if (p === "last_month") { from = new Date(y, m - 1, 1); to = new Date(y, m, 0, 23, 59, 59); label = "Last month"; }
  else if (p === "this_quarter") { const q = Math.floor(m / 3) * 3; from = new Date(y, q, 1); to = new Date(y, q + 3, 0, 23, 59, 59); label = "This quarter"; }
  else if (p === "ytd") { from = new Date(y, 0, 1); to = now; label = `Year to date ${y}`; }
  else if (p === "last_year") { from = new Date(y - 1, 0, 1); to = new Date(y - 1, 11, 31, 23, 59, 59); label = `Year ${y - 1}`; }
  else if (p === "custom") {
    if (fromStr) from = new Date(fromStr);
    if (toStr) { to = new Date(toStr); to.setHours(23, 59, 59); }
    label = `${from.toLocaleDateString()} – ${to.toLocaleDateString()}`;
  }
  return { from, to, label };
}

function TaxCalculator() {
  const { user } = useAuth();
  const _access = useAccess();
  const ownerId: string = _access.effectiveOwnerId ?? user?.id ?? "";
  const { profile } = useProfile();
  const { format, symbol, currency } = useCurrency();

  const preset = REGION_PRESETS[currency] ?? REGION_PRESETS.NGN;

  const [period, setPeriod] = useState<Period>("this_month");
  const [fromStr, setFromStr] = useState("");
  const [toStr, setToStr] = useState("");
  const [vatRate, setVatRate] = useState<number>(preset.vat);
  const [incomeTaxRate, setIncomeTaxRate] = useState<number>(preset.income);
  const [payeRate, setPayeRate] = useState<number>(preset.paye);
  const [payroll, setPayroll] = useState<number>(0);
  const [allowance, setAllowance] = useState<number>(0);

  // Update presets when currency changes
  useEffect(() => {
    const p = REGION_PRESETS[currency] ?? REGION_PRESETS.NGN;
    setVatRate(p.vat); setIncomeTaxRate(p.income); setPayeRate(p.paye);
  }, [currency]);

  const [revenue, setRevenue] = useState(0);
  const [expenses, setExpenses] = useState(0);
  const [salesCount, setSalesCount] = useState(0);
  const [expenseCount, setExpenseCount] = useState(0);
  const [loading, setLoading] = useState(false);

  // AI assistant
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  const range = useMemo(() => periodRange(period, fromStr, toStr), [period, fromStr, toStr]);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const fromIso = range.from.toISOString();
    const toIso = range.to.toISOString();
    const [salesRes, expRes] = await Promise.all([
      supabase.from("sales").select("total").eq("user_id", ownerId).eq("status", "completed").gte("sold_at", fromIso).lte("sold_at", toIso),
      supabase.from("expenses").select("amount").eq("user_id", ownerId).gte("spent_at", fromIso).lte("spent_at", toIso),
    ]);
    if (salesRes.error) toast.error(salesRes.error.message);
    if (expRes.error) toast.error(expRes.error.message);
    setRevenue((salesRes.data ?? []).reduce((s, r: any) => s + Number(r.total || 0), 0));
    setExpenses((expRes.data ?? []).reduce((s, r: any) => s + Number(r.amount || 0), 0));
    setSalesCount(salesRes.data?.length ?? 0);
    setExpenseCount(expRes.data?.length ?? 0);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user, period, fromStr, toStr]);

  const profit = revenue - expenses - payroll;
  const taxable = Math.max(0, profit - allowance);
  const incomeTax = taxable * (incomeTaxRate / 100);
  const vat = revenue * (vatRate / 100);
  const paye = payroll * (payeRate / 100);
  const totalTax = incomeTax + vat + paye;
  const netAfterTax = profit - incomeTax;

  const summaryRows: Array<[string, string]> = [
    ["Period", range.label],
    ["Region preset", preset.name],
    ["Sales transactions", String(salesCount)],
    ["Expense entries", String(expenseCount)],
    ["Total revenue", format(revenue)],
    ["Total expenses", format(expenses)],
    ["Payroll cost", format(payroll)],
    ["Gross profit", format(profit)],
    ["Allowance / deductions", format(allowance)],
    ["Taxable income", format(taxable)],
    [`VAT / Sales tax (${vatRate}% of revenue)`, format(vat)],
    [`Income tax (${incomeTaxRate}% of taxable)`, format(incomeTax)],
    [`PAYE / payroll tax (${payeRate}% of payroll)`, format(paye)],
    ["Total estimated tax", format(totalTax)],
    ["Net profit after income tax", format(netAfterTax)],
  ];

  const askAI = async () => {
    setAiLoading(true);
    setAiAnswer("");
    try {
      const ctx = {
        currency: currency as CurrencyCode, region: preset.name, period: range.label,
        revenue, expenses, payroll, allowance, profit, taxable,
        rates: { vat: vatRate, income: incomeTaxRate, paye: payeRate },
        result: { vat, incomeTax, paye, totalTax, netAfterTax },
      };
      const { data, error } = await supabase.functions.invoke("tax-assistant", { body: { question: aiQuestion, context: ctx } });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setAiAnswer((data as any)?.answer ?? "");
    } catch (e: any) {
      toast.error(e.message || "AI request failed");
    } finally { setAiLoading(false); }
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    const business = profile?.business_name || "Your Business";
    doc.setFontSize(18); doc.text("Tax Filing Estimate", 14, 18);
    doc.setFontSize(11); doc.text(business, 14, 26);
    doc.setFontSize(9); doc.setTextColor(120);
    doc.text(`Generated ${new Date().toLocaleString()} • Region: ${preset.name}`, 14, 32);
    doc.setTextColor(0);
    autoTable(doc, {
      startY: 38, head: [["Item", "Value"]], body: summaryRows,
      styles: { fontSize: 10 }, headStyles: { fillColor: [234, 88, 12] },
    });
    const finalY = (doc as any).lastAutoTable?.finalY ?? 80;
    doc.setFontSize(8); doc.setTextColor(120);
    doc.text(`Notes: ${preset.note}`, 14, finalY + 8, { maxWidth: 180 });
    doc.text("Disclaimer: This is an estimate for planning. Consult a licensed tax advisor before filing.", 14, finalY + 18, { maxWidth: 180 });
    if (aiAnswer) {
      doc.addPage();
      doc.setFontSize(14); doc.setTextColor(0); doc.text("AI Tax Assistant Notes", 14, 18);
      doc.setFontSize(10); doc.text(doc.splitTextToSize(aiAnswer, 180), 14, 28);
    }
    doc.save(`tax-estimate-${range.from.toISOString().slice(0, 10)}_${range.to.toISOString().slice(0, 10)}.pdf`);
    toast.success("PDF downloaded");
  };

  const exportCSV = () => {
    const rows = [["Item", "Value"], ...summaryRows];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `tax-estimate-${range.from.toISOString().slice(0, 10)}.csv`; a.click();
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
            Auto-calculated from your sales & expenses. Region: <span className="font-medium text-foreground">{preset.name}</span>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={exportCSV}><FileSpreadsheet className="mr-2 h-4 w-4" /> CSV</Button>
          <Button size="sm" onClick={exportPDF} className="bg-orange-600 hover:bg-orange-700 text-white">
            <FileDown className="mr-2 h-4 w-4" /> Export PDF
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Settings</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <Label>Period</Label>
            <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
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
          {period === "custom" && (<>
            <div className="space-y-2"><Label>From</Label><Input type="date" value={fromStr} onChange={(e) => setFromStr(e.target.value)} /></div>
            <div className="space-y-2"><Label>To</Label><Input type="date" value={toStr} onChange={(e) => setToStr(e.target.value)} /></div>
          </>)}
          <div className="space-y-2"><Label>VAT / Sales tax (%)</Label><Input type="number" step="0.01" value={vatRate} onChange={(e) => setVatRate(Number(e.target.value) || 0)} /></div>
          <div className="space-y-2"><Label>Income / Company tax (%)</Label><Input type="number" step="0.01" value={incomeTaxRate} onChange={(e) => setIncomeTaxRate(Number(e.target.value) || 0)} /></div>
          <div className="space-y-2"><Label>PAYE / Payroll tax (%)</Label><Input type="number" step="0.01" value={payeRate} onChange={(e) => setPayeRate(Number(e.target.value) || 0)} /></div>
          <div className="space-y-2"><Label>Total payroll paid ({symbol})</Label><Input type="number" step="0.01" value={payroll} onChange={(e) => setPayroll(Number(e.target.value) || 0)} /></div>
          <div className="space-y-2"><Label>Allowance / deductions ({symbol})</Label><Input type="number" step="0.01" value={allowance} onChange={(e) => setAllowance(Number(e.target.value) || 0)} /></div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Revenue</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{format(revenue)}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Expenses + Payroll</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{format(expenses + payroll)}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Taxable Income</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{format(taxable)}</p></CardContent></Card>
        <Card className="border-orange-500/40"><CardHeader className="pb-2"><CardTitle className="text-xs text-orange-600">Total Estimated Tax</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-orange-600">{format(totalTax)}</p></CardContent></Card>
      </div>

      <Card className="border-primary/30">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /> AI Tax Assistant</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea placeholder="Ask anything: 'Explain my tax', 'How can I legally reduce it?', 'What deductions am I missing?'" value={aiQuestion} onChange={(e) => setAiQuestion(e.target.value)} rows={2} />
          <Button onClick={askAI} disabled={aiLoading} size="sm">
            <Sparkles className="mr-2 h-4 w-4" /> {aiLoading ? "Thinking…" : "Ask AI"}
          </Button>
          {aiAnswer && (
            <div className="rounded-md border bg-muted/40 p-3 text-sm whitespace-pre-wrap">{aiAnswer}</div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">{loading ? "Calculating…" : "Breakdown"}</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="text-right">Value</TableHead></TableRow></TableHeader>
            <TableBody>
              {summaryRows.map(([k, v]) => (
                <TableRow key={k}><TableCell>{k}</TableCell><TableCell className="text-right font-medium">{v}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-4 text-xs text-muted-foreground">{preset.note} This is an estimate. Consult a licensed tax advisor before filing.</p>
        </CardContent>
      </Card>
    </div>
  );
}
