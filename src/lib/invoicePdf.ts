import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface InvoicePdfData {
  invoiceNumber: string;
  issueDate: string;
  dueDate?: string | null;
  status: string;
  business: { name: string; email?: string | null; phone?: string | null; address?: string | null; logoUrl?: string | null };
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

async function loadImage(url: string): Promise<{ dataUrl: string; format: "PNG" | "JPEG" } | null> {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const dataUrl: string = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
    const format = blob.type.includes("png") ? "PNG" : "JPEG";
    return { dataUrl, format };
  } catch {
    return null;
  }
}

async function buildInvoiceDoc(data: InvoicePdfData) {
  const doc = new jsPDF();
  const cs = data.currencySymbol;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const logo = data.business.logoUrl ? await loadImage(data.business.logoUrl) : null;

  if (logo) {
    try {
      const gs = (doc as unknown as { GState: new (o: { opacity: number }) => unknown }).GState;
      const setGState = (doc as unknown as { setGState: (g: unknown) => void }).setGState;
      if (gs && setGState) setGState.call(doc, new gs({ opacity: 0.08 }));
      const wmSize = 120;
      doc.addImage(logo.dataUrl, logo.format, (pageW - wmSize) / 2, (pageH - wmSize) / 2, wmSize, wmSize, undefined, "FAST");
      if (gs && setGState) setGState.call(doc, new gs({ opacity: 1 }));
    } catch { /* ignore watermark errors */ }
  }

  if (logo) {
    try { doc.addImage(logo.dataUrl, logo.format, 14, 12, 22, 22, undefined, "FAST"); } catch { /* ignore */ }
  }

  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text("INVOICE", logo ? 42 : 14, 22);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  const bx = logo ? 42 : 14;
  doc.text(data.business.name, bx, 30);
  if (data.business.email) doc.text(data.business.email, bx, 35);
  if (data.business.phone) doc.text(data.business.phone, bx, 40);
  if (data.business.address) doc.text(data.business.address, bx, 45);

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
    body: data.items.map((i) => [i.description, String(i.quantity), fmt(cs, i.unit_price), fmt(cs, i.total)]),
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
  return doc;
}

export async function generateInvoicePdf(data: InvoicePdfData) {
  const doc = await buildInvoiceDoc(data);
  doc.save(`invoice-${data.invoiceNumber}.pdf`);
}

export async function printInvoicePdf(data: InvoicePdfData) {
  const doc = await buildInvoiceDoc(data);
  doc.autoPrint();
  const url = doc.output("bloburl");
  const w = window.open(url, "_blank");
  if (!w) {
    // Popup blocked — fall back to download
    doc.save(`invoice-${data.invoiceNumber}.pdf`);
  }
}

