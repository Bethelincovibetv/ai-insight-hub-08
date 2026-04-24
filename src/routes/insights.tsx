import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Sparkles, Send, Loader2, FileSpreadsheet, Download } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/insights")({
  component: () => (
    <AppShell>
      <Insights />
    </AppShell>
  ),
});

const suggestions = [
  "What are my top selling products?",
  "Which customers should I follow up with?",
  "What products are running low on stock?",
  "How is my business performing this month?",
];

// Strip stray markdown the model might still produce so the answer reads cleanly.
function cleanText(s: string): string {
  return s
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/_(.+?)_/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[\*\+]\s+/gm, "- ");
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function Insights() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const ask = async (q: string) => {
    if (!q.trim()) return;
    setLoading(true);
    setAnswer(null);
    try {
      const { data, error } = await supabase.functions.invoke("business-insights", {
        body: { question: q.trim().slice(0, 500) },
      });
      if (error) throw error;
      if (data?.error) {
        toast.error(data.error);
      } else {
        setAnswer(cleanText(data?.answer ?? "No answer."));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to get insights");
    } finally {
      setLoading(false);
    }
  };

  const exportSpreadsheet = async () => {
    setExporting(true);
    try {
      const { data, error } = await supabase.functions.invoke("export-data", { body: {} });
      if (error) throw error;
      if (data?.error) {
        toast.error(data.error);
        return;
      }
      const sheets = data?.sheets as Record<string, string> | undefined;
      if (!sheets) {
        toast.error("No data to export yet");
        return;
      }
      Object.entries(sheets).forEach(([name, content]) => downloadCsv(name, content));
      toast.success("Spreadsheets downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">AI Insights</h1>
          <p className="text-sm text-muted-foreground">
            Ask anything about your business in plain English.
          </p>
        </div>
        <Button variant="outline" onClick={exportSpreadsheet} disabled={exporting}>
          {exporting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <FileSpreadsheet className="mr-2 h-4 w-4" />
          )}
          Export spreadsheet
        </Button>
      </div>

      <div className="rounded-2xl border bg-card p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-primary-foreground"
            style={{ background: "var(--gradient-primary)" }}
          >
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="flex-1 space-y-3">
            <Textarea
              placeholder="e.g. What's my best selling product this month?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={500}
              rows={3}
              className="resize-none"
            />
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setQuestion(s);
                    ask(s);
                  }}
                  className="rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                  disabled={loading}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex justify-end">
              <Button onClick={() => ask(question)} disabled={loading || !question.trim()}>
                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                Ask AI
              </Button>
            </div>
          </div>
        </div>
      </div>

      {(loading || answer) && (
        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase text-muted-foreground">
            <Sparkles className="h-3 w-3" /> Insight
          </div>
          {loading ? (
            <div className="space-y-2">
              <div className="h-3 w-3/4 animate-pulse rounded bg-muted" />
              <div className="h-3 w-full animate-pulse rounded bg-muted" />
              <div className="h-3 w-5/6 animate-pulse rounded bg-muted" />
            </div>
          ) : (
            <div className="whitespace-pre-wrap text-sm leading-relaxed">{answer}</div>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-dashed bg-card/50 p-5 text-sm text-muted-foreground">
        <div className="mb-1 flex items-center gap-2 font-medium text-foreground">
          <Download className="h-4 w-4" /> Tip
        </div>
        Click <span className="font-medium">Export spreadsheet</span> any time to download your
        products, customers, and sales as CSV files. Open them in Excel, Google Sheets, or send
        them to your accountant.
      </div>
    </div>
  );
}
