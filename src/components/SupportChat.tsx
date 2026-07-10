import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Send,
  Sparkles,
  Paperclip,
  Smile,
  Reply,
  X,
  Image as ImageIcon,
  Search,
  ArrowLeft,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Thread {
  id: string;
  owner_id: string;
  subject: string;
  status: string;
  last_message_at: string;
  business?: string;
  avatar?: string | null;
}
interface Msg {
  id: string;
  thread_id: string;
  sender_id: string;
  sender_role: string;
  content: string;
  created_at: string;
  reply_to_id?: string | null;
  attachment_url?: string | null;
  attachment_type?: string | null;
  attachment_name?: string | null;
}

const EMOJIS = [
  "😀","😁","😂","🤣","😊","😍","🥰","😎","🤔","🙄",
  "😢","😭","😡","🥳","😴","👍","👎","🙏","👏","🙌",
  "💪","❤️","🔥","✨","🎉","💯","✅","❌","⚠️","💰",
];

export function SupportChat({ agentRole = "support" as "support" | "admin" }: { agentRole?: "support" | "admin" }) {
  const { user } = useAuth();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const [showListOnMobile, setShowListOnMobile] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const active = useMemo(() => threads.find((t) => t.id === activeId) ?? null, [threads, activeId]);

  const loadThreads = async () => {
    const [{ data: ts }, { data: profiles }] = await Promise.all([
      supabase.from("support_threads").select("*").order("last_message_at", { ascending: false }).limit(200),
      supabase.from("profiles").select("id,business_name,full_name,avatar_url"),
    ]);
    const map = new Map(
      (profiles ?? []).map((p) => [p.id, { name: p.business_name ?? p.full_name ?? "Business", avatar: p.avatar_url ?? null }]),
    );
    const list = (ts ?? []).map((t) => {
      const info = map.get(t.owner_id);
      return { ...t, business: info?.name ?? "Business", avatar: info?.avatar ?? null } as Thread;
    });
    setThreads(list);
    if (!activeId && list[0]) setActiveId(list[0].id);
  };

  useEffect(() => { loadThreads(); /* eslint-disable-next-line */ }, []);

  useEffect(() => {
    if (!activeId) return;
    const load = async () => {
      const { data } = await supabase
        .from("support_messages")
        .select("*")
        .eq("thread_id", activeId)
        .order("created_at", { ascending: true });
      setMessages((data as Msg[]) ?? []);
      setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }), 60);
    };
    load();
    const ch = supabase
      .channel(`supp-${activeId}-${Math.random().toString(36).slice(2, 6)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_messages", filter: `thread_id=eq.${activeId}` },
        () => load(),
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [activeId]);

  const sendMessage = async (payload: Partial<Msg>) => {
    if (!user || !activeId) return;
    const { error } = await supabase.from("support_messages").insert({
      thread_id: activeId,
      sender_id: user.id,
      sender_role: agentRole,
      content: payload.content ?? "",
      reply_to_id: replyTo?.id ?? null,
      attachment_url: payload.attachment_url ?? null,
      attachment_type: payload.attachment_type ?? null,
      attachment_name: payload.attachment_name ?? null,
    });
    if (error) { toast.error(error.message); return; }
    setText("");
    setReplyTo(null);
    loadThreads();
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    await sendMessage({ content: text.trim() });
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (file.size > 15 * 1024 * 1024) { toast.error("File must be under 15MB"); return; }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "bin";
      const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("support-attachments")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw upErr;
      const { data: signed } = await supabase.storage
        .from("support-attachments")
        .createSignedUrl(path, 60 * 60 * 24 * 7);
      const url = signed?.signedUrl ?? "";
      await sendMessage({
        content: text.trim(),
        attachment_url: url,
        attachment_type: file.type,
        attachment_name: file.name,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const aiSuggest = async () => {
    if (!activeId) return;
    setAiBusy(true);
    try {
      const recent = messages.slice(-8);
      const { data, error } = await supabase.functions.invoke("support-ai", {
        body: { messages: recent.map((m) => ({ sender_role: m.sender_role, content: m.content })), businessName: active?.business },
      });
      if (error) throw error;
      if (data?.reply) setText(data.reply);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI failed");
    } finally { setAiBusy(false); }
  };

  const close = async () => {
    if (!activeId) return;
    await supabase.from("support_threads").update({ status: "closed" }).eq("id", activeId);
    loadThreads();
  };

  const filtered = threads.filter((t) =>
    t.business?.toLowerCase().includes(search.toLowerCase()) || t.subject?.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="grid gap-3 md:grid-cols-[320px_1fr]">
      {/* Thread list */}
      <Card className={cn("flex max-h-[70vh] flex-col overflow-hidden p-0", !showListOnMobile && "hidden md:flex")}>
        <div className="border-b p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search businesses…"
              className="pl-8"
            />
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          {filtered.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No conversations.</p>
          ) : (
            <ul className="divide-y">
              {filtered.map((t) => {
                const initials = (t.business ?? "B").slice(0, 2).toUpperCase();
                const isActive = t.id === activeId;
                return (
                  <li key={t.id}>
                    <button
                      onClick={() => { setActiveId(t.id); setShowListOnMobile(false); }}
                      className={cn(
                        "flex w-full items-center gap-3 px-3 py-3 text-left transition-colors",
                        isActive ? "bg-accent" : "hover:bg-accent/50",
                      )}
                    >
                      {t.avatar ? (
                        <img src={t.avatar} alt={t.business} className="h-10 w-10 shrink-0 rounded-full object-cover" />
                      ) : (
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium">{t.business}</span>
                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {formatDistanceToNow(new Date(t.last_message_at), { addSuffix: false })}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs text-muted-foreground">{t.subject || "Support conversation"}</span>
                          <Badge variant={t.status === "open" ? "default" : "secondary"} className="shrink-0 text-[10px]">
                            {t.status}
                          </Badge>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Card>

      {/* Chat pane */}
      <Card className={cn("flex h-[70vh] flex-col overflow-hidden p-0", showListOnMobile && "hidden md:flex")}>
        {active ? (
          <>
            <div className="flex items-center gap-3 border-b px-3 py-2">
              <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setShowListOnMobile(true)}>
                <ArrowLeft className="h-4 w-4" />
              </Button>
              {active.avatar ? (
                <img src={active.avatar} alt={active.business} className="h-9 w-9 rounded-full object-cover" />
              ) : (
                <div className="grid h-9 w-9 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {(active.business ?? "B").slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{active.business}</div>
                <div className="truncate text-[11px] text-muted-foreground">{active.subject}</div>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={close}>Close</Button>
            </div>

            <div
              ref={scrollRef}
              className="flex-1 space-y-1.5 overflow-y-auto px-2 py-3 sm:px-4"
              style={{ background: "#ECE5DD" }}
            >
              {messages.length === 0 ? (
                <p className="pt-6 text-center text-sm text-muted-foreground">No messages yet — say hello 👋</p>
              ) : (
                messages.map((m) => {
                  const mine = m.sender_role === agentRole || (agentRole === "admin" && m.sender_role === "support");
                  const isAi = m.sender_role === "ai";
                  const replied = m.reply_to_id ? messages.find((x) => x.id === m.reply_to_id) : null;
                  return (
                    <SwipeReplyRow key={m.id} onReply={() => setReplyTo(m)} mine={mine}>
                      <div className={cn("group flex w-full items-end gap-1", mine ? "justify-end" : "justify-start")}>
                        {!mine && (
                          <button
                            type="button"
                            onClick={() => setReplyTo(m)}
                            className="opacity-0 transition-opacity group-hover:opacity-100"
                            title="Reply"
                          >
                            <Reply className="h-3.5 w-3.5 text-slate-500" />
                          </button>
                        )}
                        <div
                          className={cn(
                            "relative max-w-[82%] rounded-2xl px-3 py-1.5 text-sm shadow-sm",
                            mine ? "rounded-tr-sm text-slate-900" : isAi ? "rounded-tl-sm bg-violet-50 text-slate-900" : "rounded-tl-sm bg-white text-slate-900",
                          )}
                          style={mine ? { background: "#DCF8C6" } : undefined}
                        >
                          {replied && (
                            <div className="mb-1 rounded border-l-2 border-primary/60 bg-black/5 px-2 py-1 text-[11px]">
                              <div className="font-medium text-primary">
                                {replied.sender_role === agentRole ? "You" : replied.sender_role === "ai" ? "AI" : "Business"}
                              </div>
                              <div className="line-clamp-2 opacity-80">{replied.content || replied.attachment_name}</div>
                            </div>
                          )}
                          {isAi && (
                            <div className="mb-0.5 inline-flex items-center gap-1 text-[10px] font-medium uppercase text-violet-700">
                              <Sparkles className="h-2.5 w-2.5" /> AI
                            </div>
                          )}
                          {m.attachment_url && m.attachment_type?.startsWith("image/") && (
                            <a href={m.attachment_url} target="_blank" rel="noreferrer">
                              <img
                                src={m.attachment_url}
                                alt={m.attachment_name ?? "attachment"}
                                className="mb-1 max-h-64 rounded-md object-cover"
                              />
                            </a>
                          )}
                          {m.attachment_url && !m.attachment_type?.startsWith("image/") && (
                            <a
                              href={m.attachment_url}
                              target="_blank"
                              rel="noreferrer"
                              className="mb-1 flex items-center gap-2 rounded-md border bg-white/60 p-2 text-xs hover:bg-white"
                            >
                              <ImageIcon className="h-4 w-4" />
                              <span className="truncate">{m.attachment_name ?? "Attachment"}</span>
                            </a>
                          )}
                          {m.content && <p className="whitespace-pre-wrap break-words leading-snug">{m.content}</p>}
                          <div className="mt-0.5 text-right text-[10px] text-slate-500">
                            {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </div>
                        </div>
                        {mine && (
                          <button
                            type="button"
                            onClick={() => setReplyTo(m)}
                            className="opacity-0 transition-opacity group-hover:opacity-100"
                            title="Reply"
                          >
                            <Reply className="h-3.5 w-3.5 text-slate-500" />
                          </button>
                        )}
                      </div>
                    </SwipeReplyRow>
                  );
                })
              )}
            </div>

            {replyTo && (
              <div className="flex items-center gap-2 border-t bg-muted/50 px-3 py-1.5">
                <Reply className="h-3.5 w-3.5 text-primary" />
                <div className="min-w-0 flex-1 text-xs">
                  <div className="font-medium text-primary">Replying to {replyTo.sender_role === agentRole ? "yourself" : "Business"}</div>
                  <div className="truncate text-muted-foreground">{replyTo.content || replyTo.attachment_name}</div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setReplyTo(null)}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}

            <form onSubmit={send} className="flex items-center gap-1 border-t p-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button type="button" variant="ghost" size="icon" title="Emoji">
                    <Smile className="h-5 w-5" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-64 p-2">
                  <div className="grid grid-cols-8 gap-1 text-xl">
                    {EMOJIS.map((e) => (
                      <button
                        key={e}
                        type="button"
                        onClick={() => setText((t) => t + e)}
                        className="rounded p-1 hover:bg-accent"
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                title="Attach image or file"
              >
                <Paperclip className="h-5 w-5" />
              </Button>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept="image/*,application/pdf"
                onChange={onPickFile}
              />
              <Input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={uploading ? "Uploading…" : "Type a message"}
                className="flex-1"
                disabled={uploading}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={aiSuggest}
                disabled={aiBusy}
                title="AI draft"
              >
                <Sparkles className={cn("h-5 w-5", aiBusy && "animate-pulse")} />
              </Button>
              <Button type="submit" size="icon" disabled={!text.trim() && !uploading}>
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </>
        ) : (
          <div className="grid flex-1 place-items-center p-8 text-sm text-muted-foreground">
            Select a conversation to start replying.
          </div>
        )}
      </Card>
    </div>
  );
}

function SwipeReplyRow({
  children,
  onReply,
  mine,
}: {
  children: React.ReactNode;
  onReply: () => void;
  mine: boolean;
}) {
  const [dx, setDx] = useState(0);
  const startX = useRef<number | null>(null);
  const fired = useRef(false);
  const THRESHOLD = 60;

  return (
    <div
      style={{ transform: `translateX(${dx}px)`, transition: startX.current === null ? "transform 180ms ease" : "none" }}
      className="relative"
      onTouchStart={(e) => {
        startX.current = e.touches[0].clientX;
        fired.current = false;
      }}
      onTouchMove={(e) => {
        if (startX.current === null) return;
        const delta = e.touches[0].clientX - startX.current;
        // swipe right for others' messages, left for mine (WhatsApp behavior)
        const constrained = mine ? Math.min(0, Math.max(delta, -100)) : Math.max(0, Math.min(delta, 100));
        setDx(constrained);
        if (!fired.current && Math.abs(constrained) >= THRESHOLD) {
          fired.current = true;
          if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(15);
          onReply();
        }
      }}
      onTouchEnd={() => {
        startX.current = null;
        setDx(0);
      }}
    >
      {children}
    </div>
  );
}
