import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface InvoicePdfData {
  invoiceNumber: string;
  issueDate: string;
  dueDate?: string | null;
  status: string;
  business: { name: string; email?: string | null; phone?: string | null; address?: string | null };
  customer: { name: string; email?: string | null; phone?: string | null; company?: string | null };
  items: { description: string; quantity: number; unit_price: number; total: number }[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  notes?: string | null;
  currencySymbol: string;
}

const fmt = (s: string, n: number) =>
  `${s}${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function generateInvoicePdf(data: InvoicePdfData) {
  const doc = new jsPDF();
  const cs = data.currencySymbol;

  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text("INVOICE", 14, 20);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(data.business.name, 14, 30);
  if (data.business.email) doc.text(data.business.email, 14, 35);
  if (data.business.phone) doc.text(data.business.phone, 14, 40);
  if (data.business.address) doc.text(data.business.address, 14, 45);

  doc.setFontSize(10);
  doc.text(`Invoice #: ${data.invoiceNumber}`, 140, 30);
  doc.text(`Issue: ${data.issueDate}`, 140, 35);
  if (data.dueDate) doc.text(`Due: ${data.dueDate}`, 140, 40);
  doc.text(`Status: ${data.status.toUpperCase()}`, 140, 45);

  doc.setFont("helvetica", "bold");
  doc.text("Bill To:", 14, 60);
  doc.setFont("helvetica", "normal");
  doc.text(data.customer.name, 14, 66);
  if (data.customer.company) doc.text(data.customer.company, 14, 71);
  if (data.customer.email) doc.text(data.customer.email, 14, 76);
  if (data.customer.phone) doc.text(data.customer.phone, 14, 81);

  autoTable(doc, {
    startY: 92,
    head: [["Description", "Qty", "Unit Price", "Total"]],
    body: data.items.map((i) => [
      i.description,
      String(i.quantity),
      fmt(cs, i.unit_price),
      fmt(cs, i.total),
    ]),
    headStyles: { fillColor: [37, 99, 235] },
  });

  // @ts-expect-error lastAutoTable is set by autotable
  const finalY = doc.lastAutoTable.finalY + 10;
  doc.setFontSize(10);
  doc.text(`Subtotal: ${fmt(cs, data.subtotal)}`, 140, finalY);
  doc.text(`Tax: ${fmt(cs, data.tax)}`, 140, finalY + 6);
  doc.text(`Discount: ${fmt(cs, data.discount)}`, 140, finalY + 12);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`Total: ${fmt(cs, data.total)}`, 140, finalY + 22);

  if (data.notes) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("Notes:", 14, finalY + 32);
    doc.text(doc.splitTextToSize(data.notes, 180), 14, finalY + 38);
  }

  doc.save(`invoice-${data.invoiceNumber}.pdf`);
}
