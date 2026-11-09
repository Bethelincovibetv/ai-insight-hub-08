import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Mic, MicOff, Send, Sparkles, Loader2, FileSpreadsheet, Download, CheckCircle2, AlertCircle,
  Volume2, VolumeX, Languages, LayoutDashboard, MessageSquare, PiggyBank, Target, BellRing,
  Receipt, TrendingUp, BarChart3, HeartPulse, RefreshCw, Paperclip, X,
} from "lucide-react";

/** Shrink an image to a JPEG data URL (max 1280px) so it uploads fast. */
async function compressImage(file: File): Promise<string> {
  const src: string = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error("Could not read image"));
    r.readAsDataURL(file);
  });
  const img: HTMLImageElement = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("Unsupported image"));
    i.src = src;
  });
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { useFinanceSnapshot } from "@/hooks/useFinanceSnapshot";
import { AiFinanceOverview } from "@/components/AiFinanceOverview";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/insights")({
  head: () => ({
    meta: [
      { title: "AI Financial Assistant · Track Sales AI" },
      {
        name: "description",
        content:
          "Your AI financial assistant: create budgets, set savings goals, record sales and expenses, forecast cash flow and generate reports by voice or text.",
      },
      { property: "og:title", content: "AI Financial Assistant · Track Sales AI" },
      {
        property: "og:description",
        content: "Manage personal and business finances with an AI assistant that acts on your data.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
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
  image?: string;
};

type Intent =
  | "create_sale" | "create_expense" | "create_customer" | "create_product" | "restock_product"
  | "create_budget" | "create_savings_goal" | "create_bill_reminder" | "create_recurring_expense"
  | "question" | "analysis" | "report" | "forecast" | "unclear";

interface AIResponse {
  intent: Intent;
  payload: Record<string, unknown>;
  reply: string;
  suggestions?: string[];
  error?: string;
}

const ACTION_INTENTS: Intent[] = [
  "create_sale", "create_expense", "create_customer", "create_product", "restock_product",
  "create_budget", "create_savings_goal", "create_bill_reminder", "create_recurring_expense",
];

const QUICK_ACTIONS: { label: string; icon: typeof Receipt; prompt: string; grad: string }[] = [
  { label: "Record income", icon: TrendingUp, prompt: "I want to record income — ask me what I need to provide.", grad: "grad-3" },
  { label: "Record expense", icon: Receipt, prompt: "I want to record an expense — ask me for the details.", grad: "grad-8" },
  { label: "Create budget", icon: BarChart3, prompt: "Create a monthly budget for me based on my income and spending.", grad: "grad-2" },
  { label: "Savings goal", icon: Target, prompt: "Help me set a savings goal I can realistically reach.", grad: "grad-5" },
  { label: "Bill reminder", icon: BellRing, prompt: "Set a bill reminder for me — ask what bill and when.", grad: "grad-6" },
  { label: "Monthly report", icon: FileSpreadsheet, prompt: "Generate my monthly financial report.", grad: "grad-1" },
  { label: "Analyse spending", icon: PiggyBank, prompt: "Analyse my spending this month and show where I can save.", grad: "grad-4" },
  { label: "Forecast cash flow", icon: HeartPulse, prompt: "Forecast my cash flow for the rest of the month.", grad: "grad-7" },
];

const defaultSuggestions = [
  "Analyse my last 30 days",
  "Create a 100,000 monthly budget",
  "Remind me to pay electricity every 25th",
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
function today() { return new Date().toISOString().slice(0, 10); }
function currentMonth() { return new Date().toISOString().slice(0, 7); }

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

const GREETING: Bubble = {
  id: "greeting",
  from: "ai",
  text: "Hi 👋 I'm your AI Financial Assistant. I can analyse your money, create budgets and savings goals, set bill reminders, record sales and expenses, forecast cash flow and generate reports — just ask, by voice or text, in any language.",
  at: timeLabel(),
};

function Insights() {
  const { user } = useAuth();
  const { effectiveOwnerId } = useAccess();
  const ownerId = effectiveOwnerId ?? user?.id ?? null;
  const memoryKey = ownerId ? `ai_chat_${ownerId}` : "ai_chat";
  const { snapshot, reload } = useFinanceSnapshot(ownerId);

  const [tab, setTab] = useState<"chat" | "overview">("chat");
  const [text, setText] = useState("");
  const [attached, setAttached] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const onPickImage = async (f?: File) => {
    if (!f) return;
    try { setAttached(await compressImage(f)); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not load image"); }
  };
  const [bubbles, setBubbles] = useState<Bubble[]>([GREETING]);
  const [chips, setChips] = useState<string[]>(defaultSuggestions);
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
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { audioRef.current = new Audio(MSG_SOUND); }, []);

  // Restore conversation memory for this account
  useEffect(() => {
    if (typeof window === "undefined" || !ownerId) return;
    try {
      const raw = localStorage.getItem(memoryKey);
      if (raw) {
        const saved = JSON.parse(raw) as Bubble[];
        if (Array.isArray(saved) && saved.length) setBubbles([GREETING, ...saved.slice(-40)]);
      }
    } catch { /* noop */ }
  }, [ownerId, memoryKey]);

  // Persist conversation memory
  useEffect(() => {
    if (typeof window === "undefined" || !ownerId) return;
    try {
      localStorage.setItem(memoryKey, JSON.stringify(bubbles.filter((b) => b.id !== "greeting").slice(-40).map(({ image: _img, ...rest }) => rest)));
    } catch { /* noop */ }
  }, [bubbles, ownerId, memoryKey]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [bubbles, sending, tab]);

  useEffect(() => { if (tab === "chat" && !sending) inputRef.current?.focus(); }, [tab, sending]);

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
    if (!ownerId) {
      return { products: [], customers: [], currency: "NGN", category: "small_business", recentSales: [], recentExpenses: [], finance: {} };
    }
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
      finance: {
        month: snapshot.month,
        monthIncome: snapshot.monthIncome,
        monthSpending: snapshot.monthSpending,
        monthProfit: snapshot.monthProfit,
        budgets: snapshot.budgets,
        savings: snapshot.savings,
        bills: snapshot.bills,
        recurring: snapshot.recurring,
      },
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
      if (intent === "create_budget") {
        const { error } = await supabase.from("budgets").upsert({
          user_id: ownerId,
          month: String(payload.month || currentMonth()).slice(0, 7),
          category: String(payload.category || "Total"),
          limit_amount: Number(payload.limit_amount || 0),
        }, { onConflict: "user_id,month,category" });
        if (error) throw error;
        return { ok: true, msg: `Budget set: ${payload.category ?? "Total"} — ${payload.limit_amount}.` };
      }
      if (intent === "create_savings_goal") {
        const { error } = await supabase.from("savings_goals").insert({
          user_id: ownerId, name: String(payload.name || "Savings goal"),
          target_amount: Number(payload.target_amount || 0),
          saved_amount: 0,
          target_date: payload.target_date ?? null,
          notes: payload.notes ?? null,
        });
        if (error) throw error;
        return { ok: true, msg: `Savings goal created: ${payload.name} (${payload.target_amount}).` };
      }
      if (intent === "create_bill_reminder") {
        const { error } = await supabase.from("bill_reminders").insert({
          user_id: ownerId, name: String(payload.name || "Bill"),
          amount: Number(payload.amount || 0),
          category: payload.category ?? null,
          due_date: String(payload.due_date || today()).slice(0, 10),
          repeat_interval: String(payload.repeat_interval || "monthly"),
          active: true,
          notes: payload.notes ?? null,
        });
        if (error) throw error;
        return { ok: true, msg: `Bill reminder set: ${payload.name} on ${payload.due_date}.` };
      }
      if (intent === "create_recurring_expense") {
        const { error } = await supabase.from("recurring_expenses").insert({
          user_id: ownerId, title: String(payload.title || "Recurring expense"),
          amount: Number(payload.amount || 0),
          category: payload.category ?? null,
          repeat_interval: String(payload.repeat_interval || "monthly"),
          next_due_at: String(payload.next_due_at || today()).slice(0, 10),
          active: true,
        });
        if (error) throw error;
        return { ok: true, msg: `Recurring expense scheduled: ${payload.title}.` };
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
    const image = raw === undefined ? attached : null;
    const q = (raw ?? text).trim() || (image ? "Please read this receipt and record it." : "");
    if (!q || sending) return;
    setTab("chat");
    setText("");
    setAttached(null);
    addBubble({ from: "me", text: q, image: image ?? undefined });
    setSending(true);
    try {
      const context = await fetchContext();
      const history = bubbles
        .filter((b) => b.from === "me" || b.from === "ai")
        .map((b) => ({ role: b.from === "me" ? "user" : "assistant", content: b.text }));
      const { data, error } = await supabase.functions.invoke("voice-action", {
        body: { transcript: q, image: image ?? undefined, context, history, language: langCfg.code === "auto" ? undefined : langCfg.label },
      });
      if (error) throw error;
      const res = data as AIResponse;
      if (res.error) {
        addBubble({ from: "ai", text: res.error, status: "error" });
        return;
      }
      addBubble({ from: "ai", text: res.reply || "Done." });
      if (Array.isArray(res.suggestions) && res.suggestions.length) {
        setChips(res.suggestions.filter((s) => typeof s === "string").slice(0, 3));
      }

      if (ACTION_INTENTS.includes(res.intent)) {
        const result = await executeIntent(res.intent, res.payload ?? {});
        addBubble({ from: "system", text: result.msg, status: result.ok ? "ok" : "error" });
        if (result.ok) void reload();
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

  const clearMemory = () => {
    setBubbles([GREETING]);
    setChips(defaultSuggestions);
    try { localStorage.removeItem(memoryKey); } catch { /* noop */ }
    toast.success("Conversation cleared");
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl text-primary-foreground shadow-lg" style={{ background: "var(--gradient-primary)" }}>
            <Sparkles className="h-5 w-5" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-emerald-500" />
          </div>
          <div>
            <h1 className="text-lg font-semibold leading-tight tracking-tight">AI Financial Assistant</h1>
            <p className="text-[11px] text-muted-foreground">Acts on your finances · remembers context · speaks any language</p>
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
          <Button variant="outline" size="icon" onClick={clearMemory} title="Clear conversation">
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={exportSpreadsheet} disabled={exporting}>
            {exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
            Export
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex w-full max-w-xs self-start rounded-full border bg-card p-1 shadow-sm">
        {([
          { key: "chat" as const, label: "Assistant", icon: MessageSquare },
          { key: "overview" as const, label: "Overview", icon: LayoutDashboard },
        ]).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
              tab === key ? "bg-primary/10 text-primary shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <AiFinanceOverview snapshot={snapshot} />
      ) : (
        <>
          {/* Quick actions */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {QUICK_ACTIONS.map((a) => (
              <button
                key={a.label}
                onClick={() => handleSend(a.prompt)}
                disabled={sending}
                className="nav-chip-hover flex items-center gap-2 rounded-xl border bg-card p-2 text-left text-[11px] font-medium shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50"
              >
                <span className={cn("nav-chip h-7 w-7", a.grad)}>
                  <a.icon className="h-3.5 w-3.5" />
                </span>
                <span className="truncate">{a.label}</span>
              </button>
            ))}
          </div>


          <div
            ref={scrollRef}
            className="flex h-[52vh] min-h-[320px] flex-col gap-2 overflow-y-auto rounded-2xl border p-3 sm:p-4"
            style={{ background: "#ECE5DD" }}
          >
            {bubbles.map((b) => (<ChatBubble key={b.id} bubble={b} />))}
            {sending && (
              <div className="flex items-end justify-start gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-primary-foreground" style={{ background: "var(--gradient-primary)" }}>
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <div className="rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-xs text-slate-600 shadow">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
                    <span className="ml-1">Thinking…</span>
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {chips.map((s) => (
              <button key={s} onClick={() => handleSend(s)} disabled={sending}
                className="shrink-0 rounded-full border bg-card px-3 py-1.5 text-xs text-foreground shadow-sm transition-colors hover:bg-accent disabled:opacity-50">
                {s}
              </button>
            ))}
          </div>

          {attached && (
            <div className="relative w-fit">
              <img src={attached} alt="Attached receipt" className="h-20 w-20 rounded-xl border object-cover shadow" />
              <button type="button" onClick={() => setAttached(null)} aria-label="Remove image"
                className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground shadow">
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => { void onPickImage(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="flex items-center gap-2 rounded-full border bg-card p-1.5 shadow-sm">
            <Button type="button" size="icon" variant="ghost" onClick={() => fileRef.current?.click()}
              className="h-10 w-10 shrink-0 rounded-full" aria-label="Attach receipt image" disabled={sending}>
              <Paperclip className="h-5 w-5" />
            </Button>
            <Button type="button" size="icon" variant={listening ? "destructive" : "secondary"}
              onClick={listening ? stopListening : startListening}
              className="h-10 w-10 shrink-0 rounded-full"
              aria-label={listening ? "Stop recording" : "Start recording"}>
              {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </Button>
            <Input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleSend(); }}
              placeholder={listening ? "Listening…" : "Ask, or tell me what to do…"}
              className="flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0" maxLength={500} />
            <Button onClick={() => handleSend()} disabled={sending || (!text.trim() && !attached)} size="icon" className="h-10 w-10 shrink-0 rounded-full">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
          {!speechSupported && (
            <p className="text-center text-[10px] text-muted-foreground">
              <Download className="mr-1 inline h-3 w-3" /> Voice works best in Chrome
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Renders AI markdown-ish text (bullets + bold) without extra dependencies. */
function RichText({ text }: { text: string }) {
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  return (
    <div className="space-y-1">
      {lines.map((line, i) => {
        const bullet = /^\s*[-*•]\s+/.test(line);
        const clean = line.replace(/^\s*[-*•]\s+/, "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/[*_`#]/g, "");
        return bullet ? (
          <p key={i} className="flex gap-2 leading-snug">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
            <span>{clean}</span>
          </p>
        ) : (
          <p key={i} className="leading-snug">{clean}</p>
        );
      })}
    </div>
  );
}

function ChatBubble({ bubble }: { bubble: Bubble }) {
  if (bubble.from === "system") {
    const ok = bubble.status === "ok";
    if (!bubble.text) return null;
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
    <div className={`flex items-end gap-2 ${mine ? "justify-end" : "justify-start"}`}>
      {!mine && (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-primary-foreground shadow" style={{ background: "var(--gradient-primary)" }}>
          <Sparkles className="h-3.5 w-3.5" />
        </span>
      )}
      <div
        className={cn(
          "relative max-w-[84%] rounded-2xl px-3.5 py-2.5 text-sm text-slate-900 shadow-md",
          mine ? "rounded-tr-sm" : "rounded-tl-sm bg-white",
        )}
        style={mine ? { background: "#DCF8C6" } : undefined}
      >
        {bubble.image && <img src={bubble.image} alt="Receipt" className="mb-1.5 max-h-60 rounded-lg object-cover" />}
        {mine ? <p className="whitespace-pre-wrap leading-snug">{bubble.text}</p> : <RichText text={bubble.text} />}
        <span className="mt-1 block text-right text-[10px] text-slate-500">{bubble.at}</span>
      </div>
    </div>
  );
}
