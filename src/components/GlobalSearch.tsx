import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search, Mic, MicOff, Sparkles, Loader2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type Page = { to: string; label: string; keywords?: string };

const PAGES: Page[] = [
  { to: "/dashboard", label: "Dashboard", keywords: "home overview stats" },
  { to: "/customers", label: "Customers", keywords: "clients contacts leads" },
  { to: "/groups", label: "Customer Groups", keywords: "segments tags" },
  { to: "/products", label: "Products", keywords: "inventory stock items menu" },
  { to: "/sales", label: "Sales", keywords: "transactions revenue orders" },
  { to: "/orders", label: "Orders", keywords: "storefront orders bookings" },
  { to: "/expenses", label: "Expenses", keywords: "costs spending bills" },
  { to: "/invoices", label: "Invoices", keywords: "billing receipts" },
  { to: "/tax", label: "Tax Calculator", keywords: "tax filing vat gst" },
  { to: "/reports", label: "Reports", keywords: "analytics charts export" },
  { to: "/team", label: "Team", keywords: "staff members employees" },
  { to: "/insights", label: "AI Insights", keywords: "ai analytics suggestions" },
  { to: "/notifications", label: "Notifications", keywords: "alerts" },
  { to: "/feedback", label: "Feedback", keywords: "reviews ratings" },
  { to: "/chat", label: "Customer Support", keywords: "help support" },
  { to: "/help", label: "How-to Guide", keywords: "tutorial docs" },
  { to: "/subscription", label: "Subscription", keywords: "billing plan upgrade" },
  { to: "/settings", label: "Settings", keywords: "preferences profile account" },
];

type CustomerHit = { id: string; name: string; email: string | null; phone: string | null };

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [customers, setCustomers] = useState<CustomerHit[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{ route?: string; label?: string; tip?: string; answer?: string } | null>(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<unknown>(null);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  // Cmd/Ctrl+K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
    if (!open) {
      setQ("");
      setCustomers([]);
      setAiResult(null);
    }
  }, [open]);

  const filteredPages = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return PAGES.slice(0, 8);
    return PAGES.filter(
      (p) => p.label.toLowerCase().includes(t) || (p.keywords ?? "").includes(t),
    ).slice(0, 8);
  }, [q]);

  // Debounced customer search
  useEffect(() => {
    const t = q.trim();
    if (!t) { setCustomers([]); return; }
    const id = setTimeout(async () => {
      const { data } = await supabase
        .from("customers")
        .select("id,name,email,phone")
        .or(`name.ilike.%${t}%,email.ilike.%${t}%,phone.ilike.%${t}%`)
        .limit(5);
      setCustomers((data ?? []) as CustomerHit[]);
    }, 250);
    return () => clearTimeout(id);
  }, [q]);

  const askAI = async () => {
    if (!q.trim()) return;
    setAiLoading(true);
    setAiResult(null);
    try {
      const { data, error } = await supabase.functions.invoke("ai-search", {
        body: { query: q, pages: PAGES.map(({ to, label }) => ({ to, label })) },
      });
      if (error) throw error;
      if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
      setAiResult(data as typeof aiResult);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "AI search failed");
    } finally {
      setAiLoading(false);
    }
  };

  const startVoice = () => {
    const SR = (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
      .SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SR) { toast.error("Voice not supported in this browser"); return; }
    const r = new (SR as new () => {
      lang: string; interimResults: boolean; continuous: boolean;
      onresult: (e: { results: { 0: { transcript: string } }[] }) => void;
      onend: () => void; onerror: (e: { error: string }) => void;
      start: () => void; stop: () => void;
    })();
    r.lang = "en-US"; r.interimResults = false; r.continuous = false;
    r.onresult = (e) => { const text = e.results[0][0].transcript; setQ(text); };
    r.onend = () => setListening(false);
    r.onerror = (e) => { setListening(false); toast.error(`Voice: ${e.error}`); };
    recognitionRef.current = r;
    setListening(true);
    r.start();
  };
  const stopVoice = () => {
    const r = recognitionRef.current as { stop: () => void } | null;
    r?.stop();
    setListening(false);
  };

  const go = (to: string) => {
    setOpen(false);
    navigate({ to });
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="gap-2 text-muted-foreground"
        aria-label="Search"
      >
        <Search className="h-4 w-4" />
        <span className="hidden sm:inline">Search…</span>
        <kbd className="hidden md:inline rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono">⌘K</kbd>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl p-0 gap-0">
          <DialogTitle className="sr-only">Search</DialogTitle>
          <div className="flex items-center gap-2 border-b p-3">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <Input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") askAI(); }}
              placeholder="Search pages, customers, or ask anything…"
              className="border-0 shadow-none focus-visible:ring-0 px-0"
            />
            <Button
              size="icon"
              variant={listening ? "default" : "ghost"}
              onClick={listening ? stopVoice : startVoice}
              aria-label={listening ? "Stop voice" : "Voice search"}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
            <Button size="sm" onClick={askAI} disabled={!q.trim() || aiLoading} className="gap-1">
              {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Ask AI
            </Button>
          </div>

          <div className="max-h-[60vh] overflow-y-auto p-2">
            {aiResult && (
              <div className="m-2 rounded-lg border bg-accent/30 p-3">
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1">
                  <Sparkles className="h-3.5 w-3.5" /> AI Suggestion
                </div>
                {aiResult.answer && <p className="text-sm mb-2">{aiResult.answer}</p>}
                {aiResult.tip && <p className="text-xs text-muted-foreground mb-2">{aiResult.tip}</p>}
                {aiResult.route && (
                  <Button size="sm" onClick={() => go(aiResult.route!)} className="gap-1">
                    Go to {aiResult.label ?? aiResult.route} <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            )}

            <div className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">Pages</div>
            {filteredPages.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground">No pages match.</div>}
            {filteredPages.map((p) => (
              <button
                key={p.to}
                onClick={() => go(p.to)}
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-sm hover:bg-accent text-left"
              >
                <span>{p.label}</span>
                <span className="text-xs text-muted-foreground">{p.to}</span>
              </button>
            ))}

            {customers.length > 0 && (
              <>
                <div className="px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground">Customers</div>
                {customers.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => go("/customers")}
                    className="flex w-full flex-col rounded-md px-3 py-2 text-sm hover:bg-accent text-left"
                  >
                    <span className="font-medium">{c.name}</span>
                    <span className="text-xs text-muted-foreground">{c.email ?? c.phone ?? ""}</span>
                  </button>
                ))}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
