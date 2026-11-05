import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type Preset = "today" | "week" | "month" | "lastMonth" | "year" | "all" | "custom";

const PRESETS: { key: Preset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "lastMonth", label: "Last month" },
  { key: "year", label: "This year" },
  { key: "all", label: "All time" },
  { key: "custom", label: "Custom" },
];

export function rangeFor(p: Preset, from: string, to: string): [Date | null, Date | null] {
  const n = new Date();
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  switch (p) {
    case "today":
      return [start(n), null];
    case "week": {
      const s = start(n);
      s.setDate(s.getDate() - s.getDay());
      return [s, null];
    }
    case "month":
      return [new Date(n.getFullYear(), n.getMonth(), 1), null];
    case "lastMonth":
      return [new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 1)];
    case "year":
      return [new Date(n.getFullYear(), 0, 1), null];
    case "all":
      return [null, null];
    case "custom": {
      const f = from ? new Date(from + "T00:00:00") : null;
      const t = to ? new Date(to + "T00:00:00") : null;
      if (t) t.setDate(t.getDate() + 1);
      return [f, t];
    }
  }
}

const esc = (v: unknown) => {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

interface Props<T> {
  rows: T[];
  name: string;
  getDate: (r: T) => string;
  header: string[];
  toRow: (r: T) => unknown[];
  totalOf?: (r: T) => number;
}

export function ExportRecordsDialog<T>({ rows, name, getDate, header, toRow, totalOf }: Props<T>) {
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<Preset>("month");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const doExport = () => {
    const [f, t] = rangeFor(preset, from, to);
    const list = rows.filter((r) => {
      const d = new Date(getDate(r));
      return (!f || d >= f) && (!t || d < t);
    });
    if (!list.length) return toast.error("No records in that date range");
    const lines = [header.join(","), ...list.map((r) => toRow(r).map(esc).join(","))];
    if (totalOf) {
      const total = list.reduce((s, r) => s + Number(totalOf(r) || 0), 0);
      lines.push("", `Total,${total}`);
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const tag = preset === "custom" ? `${from || "start"}_to_${to || "today"}` : preset;
    a.href = url;
    a.download = `${name}-${tag}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${list.length} records`);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Download className="mr-2 h-4 w-4" /> Export
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export records</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Button
                key={p.key}
                size="sm"
                variant={preset === p.key ? "default" : "outline"}
                onClick={() => setPreset(p.key)}
              >
                {p.label}
              </Button>
            ))}
          </div>
          {preset === "custom" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="exp-from">From</Label>
                <Input id="exp-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="exp-to">To</Label>
                <Input id="exp-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>
          )}
          <Button className="w-full" onClick={doExport}>
            <Download className="mr-2 h-4 w-4" /> Download CSV
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
