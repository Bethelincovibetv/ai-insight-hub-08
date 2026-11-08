import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface ScannedReceiptItem {
  name: string;
  quantity: number;
  unit_price: number;
  total: number;
}

export interface ScannedReceipt {
  merchant: string | null;
  date: string | null;
  receipt_number: string | null;
  category: string | null;
  subtotal: number | null;
  tax: number | null;
  discount: number | null;
  total: number | null;
  payment_method: string | null;
  notes: string | null;
  items: ScannedReceiptItem[];
  confidence: "high" | "medium" | "low";
}

const SYSTEM = `You extract structured data from a photo of a purchase receipt or invoice.
Return ONLY JSON with this exact shape:
{
  "merchant": string|null,
  "date": "YYYY-MM-DD"|null,
  "receipt_number": string|null,
  "category": one of "Inventory","Rent","Utilities","Salaries","Marketing","Transport","Supplies","Office","Other",
  "subtotal": number|null,
  "tax": number|null,
  "discount": number|null,
  "total": number|null,
  "payment_method": string|null,
  "notes": string|null,
  "items": [{ "name": string, "quantity": number, "unit_price": number, "total": number }],
  "confidence": "high"|"medium"|"low"
}
Rules: numbers are plain numbers with no currency symbols or thousand separators.
Never invent values you cannot read — use null. Choose the category that best fits what was bought.
Also accept POS terminal slips, bank transfer/debit alert screenshots (Opay, PalmPay, Moniepoint, GTBank, etc.),
handwritten receipts and invoices: use the receiver/merchant as "merchant", the transaction amount as "total",
and the transaction reference as "receipt_number". Read faint or blurry text as best you can.
Only if the image clearly has no purchase or payment information, return every field null with an empty items array and confidence "low".`;

export const scanReceipt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { imageDataUrl: string; currency?: string }) => {
    if (!data?.imageDataUrl?.startsWith("data:image/")) throw new Error("An image is required");
    if (data.imageDataUrl.length > 12_000_000) throw new Error("Image is too large — try a smaller photo");
    return data;
  })
  .handler(async ({ data }): Promise<ScannedReceipt> => {
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("AI is not configured");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3.6-flash",
        messages: [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Extract this receipt. Amounts are in ${data.currency ?? "NGN"}.`,
              },
              { type: "image_url", image_url: { url: data.imageDataUrl } },
            ],
          },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (res.status === 429) throw new Error("AI is busy right now — please try again in a moment.");
    if (res.status === 402) throw new Error("AI credits exhausted.");
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`Receipt scan failed [${res.status}]: ${body}`);
      throw new Error("Could not read the receipt. Please try a clearer photo.");
    }

    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    let parsed: Partial<ScannedReceipt> = {};
    try {
      const raw = (json.choices?.[0]?.message?.content ?? "{}").replace(/```(?:json)?/gi, "");
      const start = raw.indexOf("{");
      const end = raw.lastIndexOf("}");
      parsed = JSON.parse(start >= 0 && end > start ? raw.slice(start, end + 1) : "{}") as Partial<ScannedReceipt>;
    } catch {
      throw new Error("Could not read the receipt. Please try a clearer photo.");
    }

    const num = (v: unknown): number | null => {
      const n = typeof v === "string" ? Number(v.replace(/[^0-9.-]/g, "")) : v;
      return typeof n === "number" && Number.isFinite(n) ? n : null;
    };

    const items: ScannedReceiptItem[] = Array.isArray(parsed.items)
      ? parsed.items.slice(0, 60).map((it) => {
          const quantity = num((it as ScannedReceiptItem).quantity) ?? 1;
          const unit_price = num((it as ScannedReceiptItem).unit_price) ?? 0;
          return {
            name: String((it as ScannedReceiptItem).name ?? "Item").slice(0, 120),
            quantity,
            unit_price,
            total: num((it as ScannedReceiptItem).total) ?? quantity * unit_price,
          };
        })
      : [];

    const total =
      num(parsed.total) ??
      num(parsed.subtotal) ??
      (items.length ? items.reduce((s, i) => s + (i.total || 0), 0) : null);

    return {
      merchant: parsed.merchant ? String(parsed.merchant).slice(0, 120) : null,
      date: typeof parsed.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : null,
      receipt_number: parsed.receipt_number ? String(parsed.receipt_number).slice(0, 60) : null,
      category: parsed.category ? String(parsed.category).slice(0, 40) : null,
      subtotal: num(parsed.subtotal),
      tax: num(parsed.tax),
      discount: num(parsed.discount),
      total,
      payment_method: parsed.payment_method ? String(parsed.payment_method).slice(0, 40) : null,
      notes: parsed.notes ? String(parsed.notes).slice(0, 500) : null,
      items,
      confidence: parsed.confidence === "high" || parsed.confidence === "medium" ? parsed.confidence : "low",
    };
  });
