import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sparkles, Send, Loader2, FileSpreadsheet, Download, Volume2, Square } from "lucide-react";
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
  const [speaking, setSpeaking] = useState(false);

  const supportsSpeech =
    typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

  const stopSpeak = () => {
    if (!supportsSpeech) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  };

  const speak = (text: string) => {
    if (!supportsSpeech || !text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1;
    u.pitch = 1;
    u.lang = (navigator.language || "en-US");
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  // Stop any speech if user navigates away
  useEffect(() => {
    return () => {
      if (supportsSpeech) window.speechSynthesis.cancel();
    };
  }, [supportsSpeech]);

  const ask = async (q: string) => {
    if (!q.trim()) return;
    stopSpeak();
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
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Hero header */}
      <div
        className="relative overflow-hidden rounded-3xl p-5 text-primary-foreground shadow-lg sm:p-7"
        style={{ background: "var(--gradient-primary)" }}
      >
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">AI Insights</h1>
            <p className="mt-1 text-sm text-primary-foreground/85">
              Ask anything about your business — in plain words.
            </p>
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={exportSpreadsheet}
          disabled={exporting}
          className="relative mt-4 w-full sm:w-auto"
        >
          {exporting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <FileSpreadsheet className="mr-2 h-4 w-4" />
          )}
          Export spreadsheet
        </Button>
      </div>

      {/* Suggestion chips */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {suggestions.map((s) => (
          <button
            key={s}
            onClick={() => {
              setQuestion(s);
              ask(s);
            }}
            disabled={loading}
            className="shrink-0 rounded-full border bg-card px-4 py-2 text-xs font-medium text-foreground shadow-sm transition-colors hover:bg-accent disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Answer area */}
      {(loading || answer) && (
        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" /> Insight
            </div>
            {!loading && answer && supportsSpeech && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => (speaking ? stopSpeak() : speak(answer))}
                className="h-8 rounded-full px-3 text-xs"
                aria-label={speaking ? "Stop reading" : "Read aloud"}
              >
                {speaking ? (
                  <><Square className="mr-1.5 h-3.5 w-3.5" /> Stop</>
                ) : (
                  <><Volume2 className="mr-1.5 h-3.5 w-3.5" /> Listen</>
                )}
              </Button>
            )}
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

      {!loading && !answer && (
        <div className="rounded-2xl border border-dashed bg-card/50 p-5 text-sm text-muted-foreground">
          <div className="mb-1 flex items-center gap-2 font-medium text-foreground">
            <Download className="h-4 w-4" /> Tip
          </div>
          Tap a suggestion above or type your own question. Export your data anytime as a
          spreadsheet to share with your accountant.
        </div>
      )}

      {/* Sticky composer (mobile-friendly) */}
      <div className="sticky bottom-20 z-20 rounded-2xl border bg-card p-3 shadow-lg sm:bottom-4">
        <Textarea
          placeholder="Ask anything… e.g. What's my best selling product?"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={500}
          rows={2}
          className="resize-none border-0 p-2 text-base shadow-none focus-visible:ring-0"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">{question.length}/500</span>
          <Button
            onClick={() => ask(question)}
            disabled={loading || !question.trim()}
            size="sm"
            className="rounded-full px-5"
          >
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            Ask
          </Button>
        </div>
      </div>
    </div>
  );
}
