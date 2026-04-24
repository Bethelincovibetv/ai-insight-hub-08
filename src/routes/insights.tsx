import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Sparkles, Send, Loader2 } from "lucide-react";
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

function Insights() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
        setAnswer(data?.answer ?? "No answer.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to get insights");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">AI Insights</h1>
        <p className="text-sm text-muted-foreground">
          Ask anything about your business. Powered by AI on your live data.
        </p>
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
    </div>
  );
}
