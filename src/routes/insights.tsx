import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, MicOff, Send, Sparkles, Loader2, FileSpreadsheet, Download, CheckCircle2, AlertCircle, Volume2, VolumeX, Languages } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";

export const Route = createFileRoute("/insights")({
  component: () => (
    <AppShell>
      <Insights />
    </AppShell>
  ),
});

type Bubble = {
  id: string;
  from: "me" | "ai" | "system";
  text: string;
  at: string;
  status?: "ok" | "error";
};

type Intent =
  | "create_sale" | "create_expense" | "create_customer" | "create_product" | "restock_product"
  | "question" | "analysis" | "unclear";

interface AIResponse {
  intent: Intent;
  payload: Record<string, unknown>;
  reply: string;
  error?: string;
}

const suggestions = [
  "Analyse my last 30 days of sales",
  "Which products are my top earners?",
  "Paid 2000 for transport today",
  "What should I restock first?",
];


function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function bubbleId() { return Math.random().toString(36).slice(2); }
function timeLabel() { return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }

// Tiny built-in "pop" sound (data URI WAV) for incoming messages
const MSG_SOUND = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=";

const LANGUAGES: { code: string; label: string; bcp47: string }[] = [
  { code: "auto", label: "Auto-detect", bcp47: "" },
  { code: "en", label: "English", bcp47: "en-US" },
  { code: "pidgin", label: "Nigerian Pidgin", bcp47: "en-NG" },
  { code: "yo", label: "Yoruba", bcp47: "yo-NG" },
  { code: "ig", label: "Igbo", bcp47: "ig-NG" },
  { code: "ha", label: "Hausa", bcp47: "ha-NG" },
  { code: "sw", label: "Swahili", bcp47: "sw-KE" },
  { code: "fr", label: "French", bcp47: "fr-FR" },
  { code: "es", label: "Spanish", bcp47: "es-ES" },
  { code: "pt", label: "Portuguese", bcp47: "pt-PT" },
  { code: "ar", label: "Arabic", bcp47: "ar-SA" },
  { code: "zh", label: "Chinese", bcp47: "zh-CN" },
  { code: "hi", label: "Hindi", bcp47: "hi-IN" },
];

function speak(text: string, bcp47?: string) {
  if (typeof window === "undefined") return;
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const clean = text.replace(/[*_`#>\-]/g, "").slice(0, 400);
    const u = new SpeechSynthesisUtterance(clean);
    u.rate = 1; u.pitch = 1; u.volume = 1;
    const lang = bcp47 || navigator.language || "en-US";
    u.lang = lang;
    const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
    if (voice) u.voice = voice;
    synth.speak(u);
  } catch { /* noop */ }
}

function Insights() {
  const { user } = useAuth();
  const { effectiveOwnerId } = useAccess();
  const ownerId = effectiveOwnerId ?? user?.id ?? null;

  const [text, setText] = useState("");
  const [bubbles, setBubbles] = useState<Bubble[]>([
    { id: bubbleId(), from: "ai", text: "Hi! 👋 I'm your Track Sales AI assistant. I remember our conversation. Ask me to analyse your numbers, recommend what to restock, or just record sales and expenses out loud — in any language.", at: timeLabel() },
  ]);
  const [sending, setSending] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceOut, setVoiceOut] = useState(true);
  const [lang, setLang] = useState<string>(() => {
    if (typeof window === "undefined") return "auto";
    return localStorage.getItem("ai_lang") || "auto";
  });
  const langCfg = useMemo(() => LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0], [lang]);
  useEffect(() => { try { localStorage.setItem("ai_lang", lang); } catch { /* noop */ } }, [lang]);
  const recogRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    audioRef.current = new Audio(MSG_SOUND);
  }, []);

  // Auto-scroll
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [bubbles, sending]);

  const speechSupported = useMemo(
    () => typeof window !== "undefined" && (("SpeechRecognition" in window) || ("webkitSpeechRecognition" in window)),
    []
  );

  const addBubble = (b: Omit<Bubble, "id" | "at">) => {
    setBubbles((cur) => [...cur, { ...b, id: bubbleId(), at: timeLabel() }]);
    if (b.from === "ai") {
      try { audioRef.current?.play().catch(() => {}); } catch { /* noop */ }
      if (voiceOut) speak(b.text, langCfg.bcp47 || undefined);
    }
  };

  const startListening = () => {
    if (!speechSupported) {
      toast.error("Voice not supported in this browser. Try Chrome on phone/desktop.");
      return;
    }
    const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const r = new SR();
    r.lang = langCfg.bcp47 || navigator.language || "en-US";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e: any) => {
      const t = e.results[0][0].transcript as string;
      setListening(false);
      handleSend(t);
    };
    r.onerror = () => { setListening(false); toast.error("Couldn't hear you. Try again."); };
    r.onend = () => setListening(false);
    recogRef.current = r;
    setListening(true);
    r.start();
  };

  const stopListening = () => {
    try { recogRef.current?.stop(); } catch { /* noop */ }
    setListening(false);
  };

  const fetchContext = async () => {
    if (!ownerId) return { products: [], customers: [], currency: "NGN", category: "small_business", recentSales: [], recentExpenses: [] };
    const [{ data: products }, { data: customers }, { data: settings }, { data: salesRows }, { data: expRows }] = await Promise.all([
      supabase.from("products").select("id,name,price,stock").eq("user_id", ownerId).limit(60),
      supabase.from("customers").select("id,name,phone").eq("user_id", ownerId).limit(60),
      supabase.from("user_settings").select("business_category").eq("user_id", ownerId).maybeSingle(),
      supabase.from("sales").select("quantity,total,sold_at,products(name)").eq("user_id", ownerId).order("sold_at", { ascending: false }).limit(15),
      supabase.from("expenses").select("title,amount,created_at").eq("user_id", ownerId).order("created_at", { ascending: false }).limit(15),
    ]);
    return {
      products: products ?? [],
      customers: customers ?? [],
      currency: "NGN",
      category: (settings as { business_category?: string } | null)?.business_category ?? "small_business",
      recentSales: (salesRows ?? []).map((s: any) => ({
        product: s.products?.name, quantity: s.quantity, total: Number(s.total ?? 0),
        at: s.sold_at ? new Date(s.sold_at).toISOString().slice(0, 10) : undefined,
      })),
      recentExpenses: (expRows ?? []).map((e: any) => ({
        title: e.title, amount: Number(e.amount ?? 0),
        at: e.created_at ? new Date(e.created_at).toISOString().slice(0, 10) : undefined,
      })),
    };
  };

  const executeIntent = async (intent: Intent, payload: Record<string, any>): Promise<{ ok: boolean; msg: string }> => {
    if (!ownerId) return { ok: false, msg: "Not signed in." };
    try {
      if (intent === "create_customer") {
        const { error } = await supabase.from("customers").insert({
          user_id: ownerId, name: String(payload.name || "Unnamed"),
          phone: payload.phone ?? null, notes: payload.notes ?? null, status: "customer",
        });
        if (error) throw error;
        return { ok: true, msg: `Saved customer ${payload.name}.` };
      }
      if (intent === "create_expense") {
        const { error } = await supabase.from("expenses").insert({
          user_id: ownerId, title: String(payload.title || "Expense"),
          amount: Number(payload.amount || 0), category: payload.category ?? null,
          notes: payload.note ?? payload.notes ?? null,
        });
        if (error) throw error;
        return { ok: true, msg: `Recorded expense: ${payload.title} (${payload.amount}).` };
      }
      if (intent === "create_product") {
        const { error } = await supabase.from("products").insert({
          user_id: ownerId, name: String(payload.name || "Product"),
          price: Number(payload.price || 0), stock: Number(payload.stock ?? 0),
          category: payload.category ?? null,
        });
        if (error) throw error;
        return { ok: true, msg: `Added product ${payload.name}.` };
      }
      if (intent === "restock_product") {
        let productId: string | null = payload.product_id ?? null;
        let currentStock = 0;
        if (!productId && payload.product_name) {
          const { data: p } = await supabase.from("products").select("id,stock")
            .eq("user_id", ownerId).ilike("name", `%${payload.product_name}%`).limit(1).maybeSingle();
          productId = p?.id ?? null;
          currentStock = p?.stock ?? 0;
        } else if (productId) {
          const { data: p } = await supabase.from("products").select("stock").eq("id", productId).maybeSingle();
          currentStock = p?.stock ?? 0;
        }
        if (!productId) return { ok: false, msg: `Couldn't find a product matching "${payload.product_name}".` };
        const qty = Number(payload.quantity || 0);
        const { error: logErr } = await supabase.from("product_restock_logs").insert({
          user_id: ownerId, product_id: productId, quantity: qty,
        });
        if (logErr) throw logErr;
        await supabase.from("products").update({ stock: currentStock + qty, last_restocked_at: new Date().toISOString() }).eq("id", productId);
        return { ok: true, msg: `Restocked +${qty}.` };
      }
      if (intent === "create_sale") {
        let productId: string | null = payload.product_id ?? null;
        let unitPrice = Number(payload.unit_price ?? 0);
        if (!productId && payload.product_name) {
          const { data: p } = await supabase.from("products").select("id,price")
            .eq("user_id", ownerId).ilike("name", `%${payload.product_name}%`).limit(1).maybeSingle();
          productId = p?.id ?? null;
          if (!unitPrice && p?.price) unitPrice = Number(p.price);
        } else if (productId && !unitPrice) {
          const { data: p } = await supabase.from("products").select("price").eq("id", productId).maybeSingle();
          if (p?.price) unitPrice = Number(p.price);
        }
        const qty = Number(payload.quantity || 1);
        let customerId: string | null = payload.customer_id ?? null;
        if (!customerId && payload.customer_name) {
          const { data: c } = await supabase.from("customers").select("id")
            .eq("user_id", ownerId).ilike("name", `%${payload.customer_name}%`).limit(1).maybeSingle();
          customerId = c?.id ?? null;
        }
        const total = qty * unitPrice;
        const { error } = await supabase.from("sales").insert({
          user_id: ownerId, product_id: productId, customer_id: customerId,
          quantity: qty, unit_price: unitPrice, total, status: "completed",
        });
        if (error) throw error;
        return { ok: true, msg: `Sale recorded: ${qty} × ${payload.product_name ?? "item"} = ${total}.` };
      }
      return { ok: true, msg: "" };
    } catch (e) {
      return { ok: false, msg: e instanceof Error ? e.message : "Failed" };
    }
  };

  const handleSend = async (raw?: string) => {
    const q = (raw ?? text).trim();
    if (!q || sending) return;
    setText("");
    addBubble({ from: "me", text: q });
    setSending(true);
    try {
      const context = await fetchContext();
      // Build conversation history from prior bubbles
      const history = bubbles
        .filter((b) => b.from === "me" || b.from === "ai")
        .map((b) => ({ role: b.from === "me" ? "user" : "assistant", content: b.text }));
      const { data, error } = await supabase.functions.invoke("voice-action", {
        body: { transcript: q, context, history, language: langCfg.code === "auto" ? undefined : langCfg.label },
      });
      if (error) throw error;
      const res = data as AIResponse;
      if (res.error) {
        addBubble({ from: "ai", text: res.error, status: "error" });
        return;
      }
      addBubble({ from: "ai", text: res.reply || "Done." });

      // NOTE: create_sale is intentionally excluded from auto-execution.
      // Sales must be recorded from the Sales page to avoid wrong records via chat.
      if (res.intent === "create_sale") {
        addBubble({
          from: "system",
          text: "To keep your books accurate, please record sales from the Sales page instead of chat.",
          status: "ok",
        });
        return;
      }
      const actionIntents: Intent[] = ["create_expense", "create_customer", "create_product", "restock_product"];
      if (actionIntents.includes(res.intent)) {
        const result = await executeIntent(res.intent, res.payload ?? {});
        addBubble({ from: "system", text: result.msg, status: result.ok ? "ok" : "error" });
      }
    } catch (e) {
      addBubble({ from: "ai", text: e instanceof Error ? e.message : "Something went wrong.", status: "error" });
    } finally {
      setSending(false);
    }
  };

  const exportSpreadsheet = async () => {
    setExporting(true);
    try {
      const { data, error } = await supabase.functions.invoke("export-data", { body: {} });
      if (error) throw error;
      if (data?.error) { toast.error(data.error); return; }
      const sheets = data?.sheets as Record<string, string> | undefined;
      if (!sheets) { toast.error("No data to export yet"); return; }
      Object.entries(sheets).forEach(([name, content]) => downloadCsv(name, content));
      toast.success("Spreadsheets downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally { setExporting(false); }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col h-[calc(100vh-9rem)] sm:h-[calc(100vh-7rem)]">
      <div className="flex items-center justify-between gap-2 px-1 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-full text-primary-foreground" style={{ background: "var(--gradient-primary)" }}>
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold leading-tight">AI Assistant</h1>
            <p className="text-[11px] text-muted-foreground">Speaks any language · remembers context · analyses your data</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Select value={lang} onValueChange={setLang}>
            <SelectTrigger className="h-9 w-[130px]" title="AI language">
              <span className="flex items-center gap-1.5 truncate"><Languages className="h-3.5 w-3.5" /><SelectValue /></span>
            </SelectTrigger>
            <SelectContent>
              {LANGUAGES.map((l) => (<SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={() => setVoiceOut((v) => !v)} title={voiceOut ? "Mute AI voice" : "Unmute AI voice"}>
            {voiceOut ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </Button>
          <Button variant="outline" size="sm" onClick={exportSpreadsheet} disabled={exporting}>
            {exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
            Export
          </Button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto rounded-2xl border p-3 sm:p-4 space-y-2"
        style={{ background: "#ECE5DD" }}
      >
        {bubbles.map((b) => (<ChatBubble key={b.id} bubble={b} />))}
        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm text-slate-600 shadow">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
              </span>
            </div>
          </div>
        )}
      </div>

      {bubbles.length <= 1 && (
        <div className="flex gap-2 overflow-x-auto pt-2 pb-1">
          {suggestions.map((s) => (
            <button key={s} onClick={() => handleSend(s)} disabled={sending}
              className="shrink-0 rounded-full border bg-card px-3 py-1.5 text-xs text-foreground shadow-sm hover:bg-accent disabled:opacity-50">
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="mt-2 flex items-center gap-2 rounded-full border bg-card p-1.5 shadow-sm">
        <Button type="button" size="icon" variant={listening ? "destructive" : "secondary"}
          onClick={listening ? stopListening : startListening}
          className="h-10 w-10 shrink-0 rounded-full"
          aria-label={listening ? "Stop recording" : "Start recording"}>
          {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </Button>
        <Input value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleSend(); }}
          placeholder={listening ? "Listening…" : "Speak or type in any language"}
          className="flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0" maxLength={500} />
        <Button onClick={() => handleSend()} disabled={sending || !text.trim()} size="icon" className="h-10 w-10 shrink-0 rounded-full">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </div>
      {!speechSupported && (
        <p className="mt-1 text-center text-[10px] text-muted-foreground">
          <Download className="mr-1 inline h-3 w-3" /> Voice works best in Chrome
        </p>
      )}
    </div>
  );
}

function ChatBubble({ bubble }: { bubble: Bubble }) {
  if (bubble.from === "system") {
    const ok = bubble.status === "ok";
    return (
      <div className="flex justify-center">
        <div className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] shadow ${ok ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900"}`}>
          {ok ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
          {bubble.text}
        </div>
      </div>
    );
  }
  const mine = bubble.from === "me";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className={`relative max-w-[82%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm shadow ${mine ? "rounded-tr-sm text-slate-900" : "rounded-tl-sm bg-white text-slate-900"}`}
        style={mine ? { background: "#DCF8C6" } : undefined}>
        <p className="leading-snug">{bubble.text}</p>
        <span className="mt-1 block text-right text-[10px] text-slate-500">{bubble.at}</span>
      </div>
    </div>
  );
}
