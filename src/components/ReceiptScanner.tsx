import { useRef, useState } from "react";
import { Camera, Upload, ScanLine, Loader2, Check, Pencil, PackagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAccess } from "@/hooks/useAccess";
import { useCurrency } from "@/lib/currency";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { scanReceipt, type ScannedReceipt } from "@/lib/receipt.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";

const CATEGORIES = [
  "Inventory",
  "Rent",
  "Utilities",
  "Salaries",
  "Marketing",
  "Transport",
  "Supplies",
  "Office",
  "Other",
];

interface ProductMatch {
  id: string;
  name: string;
  stock: number;
  quantity: number;
  checked: boolean;
}

/** Downscale + compress a picked image so the AI call stays small and fast. */
async function toCompressedDataUrl(file: File): Promise<string> {
  let bitmap: { width: number; height: number } & CanvasImageSource;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    const url = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error("Could not read that image"));
      r.readAsDataURL(file);
    });
    bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("This photo format isn't supported. Try a JPG or PNG."));
      img.src = url;
    });
  }
  const max = 1400;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not read that image");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

async function fingerprint(parts: (string | number | null)[]) {
  const raw = parts.map((p) => String(p ?? "").trim().toLowerCase()).join("|");
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 40);
}

function todayLocalDate() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function ReceiptScanner({
  onSaved,
  trigger,
}: {
  onSaved?: () => void;
  trigger?: "button" | "tile";
}) {
  const { effectiveOwnerId } = useAccess();
  const { format } = useCurrency();
  const { isEnabled } = usePlatformSettings();
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<ScannedReceipt | null>(null);
  const [matches, setMatches] = useState<ProductMatch[]>([]);
  const [form, setForm] = useState({
    title: "",
    category: "Other",
    amount: "",
    spent_at: todayLocalDate(),
    notes: "",
  });

  if (!isEnabled("receipt_scanner")) return null;

  const reset = () => {
    setResult(null);
    setPreview(null);
    setMatches([]);
    setScanning(false);
    setSaving(false);
  };

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setOpen(true);
    setScanning(true);
    setResult(null);
    setMatches([]);
    try {
      const dataUrl = await toCompressedDataUrl(file);
      setPreview(dataUrl);
      const scanned = await scanReceipt({ data: { imageDataUrl: dataUrl } });
      if (!scanned.total && scanned.items.length === 0 && !scanned.merchant) {
        toast.error("That doesn't look like a receipt. Try a clearer photo.");
        setScanning(false);
        return;
      }
      setResult(scanned);
      setForm({
        title: scanned.merchant ? `Purchase — ${scanned.merchant}` : "Scanned receipt",
        category: scanned.category && CATEGORIES.includes(scanned.category) ? scanned.category : "Other",
        amount: String(scanned.total ?? ""),
        spent_at: scanned.date ?? todayLocalDate(),
        notes: [
          scanned.receipt_number ? `Receipt #${scanned.receipt_number}` : null,
          scanned.payment_method ? `Paid by ${scanned.payment_method}` : null,
          scanned.notes,
        ]
          .filter(Boolean)
          .join(" • "),
      });
      await findProductMatches(scanned);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not scan that receipt");
    } finally {
      setScanning(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const findProductMatches = async (scanned: ScannedReceipt) => {
    if (!effectiveOwnerId || scanned.items.length === 0) return;
    const { data } = await supabase
      .from("products")
      .select("id, name, stock")
      .eq("user_id", effectiveOwnerId);
    if (!data) return;
    const found: ProductMatch[] = [];
    for (const item of scanned.items) {
      const needle = item.name.toLowerCase().trim();
      const p = data.find(
        (prod) =>
          prod.name.toLowerCase().trim() === needle ||
          prod.name.toLowerCase().includes(needle) ||
          needle.includes(prod.name.toLowerCase().trim()),
      );
      if (p && !found.some((f) => f.id === p.id)) {
        found.push({ id: p.id, name: p.name, stock: p.stock, quantity: Math.max(1, Math.round(item.quantity)), checked: true });
      }
    }
    setMatches(found);
  };

  const save = async (addToInventory: boolean) => {
    if (!effectiveOwnerId || !result) return;
    const amount = Number(form.amount);
    if (!form.title.trim()) return toast.error("Add a title for this expense");
    if (!Number.isFinite(amount) || amount <= 0) return toast.error("Enter a valid total amount");

    setSaving(true);
    try {
      const hasId = !!(result.merchant || result.receipt_number);
      const fp = hasId ? await fingerprint([
        result.merchant,
        result.receipt_number,
        form.spent_at,
        amount,
      ]) : null;

      const { error } = await supabase.from("expenses").insert({
        user_id: effectiveOwnerId,
        title: form.title.trim(),
        category: form.category,
        amount,
        notes: form.notes.trim() || null,
        spent_at: new Date(`${form.spent_at}T12:00:00`).toISOString(),
        receipt_fingerprint: fp,
      });

      if (error) {
        if (error.code === "23505") {
          toast.error("This receipt was already saved as an expense.");
          setSaving(false);
          return;
        }
        throw error;
      }

      if (addToInventory) {
        const chosen = matches.filter((m) => m.checked);
        for (const m of chosen) {
          await supabase
            .from("products")
            .update({ stock: m.stock + m.quantity, last_restocked_at: new Date().toISOString() })
            .eq("id", m.id);
          await supabase.from("product_restock_logs").insert({
            user_id: effectiveOwnerId,
            product_id: m.id,
            quantity: m.quantity,
            notes: `From scanned receipt${result.merchant ? ` — ${result.merchant}` : ""}`,
          });
        }
        if (chosen.length) toast.success(`Expense saved • ${chosen.length} product(s) restocked`);
        else toast.success("Expense saved from receipt");
      } else {
        toast.success("Expense saved from receipt");
      }

      setOpen(false);
      reset();
      onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save this expense");
    } finally {
      setSaving(false);
    }
  };

  const inputs = (
    <>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
    </>
  );

  return (
    <>
      {inputs}
      {trigger === "tile" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex flex-col items-start gap-2 rounded-2xl border bg-card/70 p-3 text-left shadow-sm transition hover:shadow-md"
        >
          <span className="nav-chip grad-4">
            <ScanLine className="h-4 w-4" />
          </span>
          <span className="text-sm font-medium">Scan receipt</span>
        </button>
      ) : (
        <Button variant="outline" className="gap-2" onClick={() => setOpen(true)}>
          <ScanLine className="h-4 w-4" /> Scan receipt
        </Button>
      )}

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) reset();
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScanLine className="h-5 w-5 text-primary" /> AI Receipt Scanner
            </DialogTitle>
            <DialogDescription>
              Snap or upload a receipt — we read it and fill in the expense for you. You can edit
              everything before saving.
            </DialogDescription>
          </DialogHeader>

          {!result && !scanning && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Button className="h-24 flex-col gap-2" onClick={() => cameraRef.current?.click()}>
                <Camera className="h-6 w-6" /> Take photo
              </Button>
              <Button variant="outline" className="h-24 flex-col gap-2" onClick={() => fileRef.current?.click()}>
                <Upload className="h-6 w-6" /> Upload image
              </Button>
            </div>
          )}

          {scanning && (
            <div className="flex flex-col items-center gap-3 py-10">
              {preview && (
                <img src={preview} alt="Receipt being scanned" className="max-h-40 rounded-lg border object-contain" />
              )}
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Reading your receipt…
              </div>
            </div>
          )}

          {result && !scanning && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3">
                {preview && <img src={preview} alt="Scanned receipt" className="h-16 w-16 rounded-md border object-cover" />}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{result.merchant ?? "Receipt detected"}</span>
                    <Badge variant={result.confidence === "high" ? "default" : "secondary"} className="shrink-0 text-[10px]">
                      {result.confidence} confidence
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {result.date ?? "no date"} • {format(result.total ?? 0)}
                    {result.tax ? ` • tax ${format(result.tax)}` : ""}
                  </p>
                </div>
              </div>

              {result.items.length > 0 && (
                <div className="rounded-xl border">
                  <p className="border-b px-3 py-2 text-xs font-medium text-muted-foreground">
                    Items detected ({result.items.length})
                  </p>
                  <ul className="max-h-40 divide-y overflow-y-auto text-sm">
                    {result.items.map((it, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="min-w-0 truncate">{it.name}</span>
                        <span className="shrink-0 text-muted-foreground">
                          {it.quantity} × {format(it.unit_price)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label>Title</Label>
                  <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div>
                  <Label>Category</Label>
                  <select
                    className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Total amount</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Date</Label>
                  <Input type="date" value={form.spent_at} onChange={(e) => setForm({ ...form, spent_at: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <Label>Notes</Label>
                  <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                </div>
              </div>

              {matches.length > 0 && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
                  <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                    <PackagePlus className="h-4 w-4 text-primary" /> This receipt matches products in your
                    inventory
                  </p>
                  <ul className="space-y-2">
                    {matches.map((m, i) => (
                      <li key={m.id} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={m.checked}
                          onCheckedChange={(v) =>
                            setMatches((prev) => prev.map((x, xi) => (xi === i ? { ...x, checked: !!v } : x)))
                          }
                        />
                        <span className="min-w-0 flex-1 truncate">{m.name}</span>
                        <Input
                          type="number"
                          className="h-8 w-20"
                          value={m.quantity}
                          onChange={(e) =>
                            setMatches((prev) =>
                              prev.map((x, xi) => (xi === i ? { ...x, quantity: Math.max(0, Number(e.target.value)) } : x)),
                            )
                          }
                        />
                        <span className="shrink-0 text-xs text-muted-foreground">units</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Stock is only updated if you choose “Save &amp; add to inventory”.
                  </p>
                </div>
              )}
            </div>
          )}

          {result && !scanning && (
            <DialogFooter className="flex-col gap-2 sm:flex-row">
              <Button variant="ghost" className="sm:mr-auto" onClick={reset} disabled={saving}>
                <X className="mr-2 h-4 w-4" /> Rescan
              </Button>
              {matches.length > 0 && (
                <Button variant="outline" onClick={() => save(true)} disabled={saving}>
                  <PackagePlus className="mr-2 h-4 w-4" /> Save &amp; add to inventory
                </Button>
              )}
              <Button onClick={() => save(false)} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                Save expense
              </Button>
            </DialogFooter>
          )}

          {!result && !scanning && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Pencil className="h-3.5 w-3.5" /> Nothing is saved until you review and confirm.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
