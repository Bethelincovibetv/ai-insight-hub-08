import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Send, Sparkles, LifeBuoy } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/support-inbox")({
  component: () => (
    <AppShell>
      <SupportInbox />
    </AppShell>
  ),
});

interface Thread { id: string; owner_id: string; subject: string; status: string; last_message_at: string; business?: string }
interface Msg { id: string; thread_id: string; sender_id: string; sender_role: string; content: string; created_at: string }

function SupportInbox() {
  const { user } = useAuth();
  const { isSupportAdmin, loading } = useAccess();
  const navigate = useNavigate();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loading && !isSupportAdmin) navigate({ to: "/dashboard" });
  }, [loading, isSupportAdmin, navigate]);

  const loadThreads = async () => {
    const [{ data: ts }, { data: profiles }] = await Promise.all([
      supabase.from("support_threads").select("*").order("last_message_at", { ascending: false }).limit(200),
      supabase.from("profiles").select("id,business_name,full_name"),
    ]);
    const map = new Map((profiles ?? []).map((p) => [p.id, p.business_name ?? p.full_name ?? "Business"]));
    const list = (ts ?? []).map((t) => ({ ...t, business: map.get(t.owner_id) ?? "Business" })) as Thread[];
    setThreads(list);
    if (!activeId && list[0]) setActiveId(list[0].id);
  };

  useEffect(() => {
    if (isSupportAdmin) loadThreads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSupportAdmin]);

  useEffect(() => {
    if (!activeId) return;
    const load = async () => {
      const { data } = await supabase.from("support_messages").select("*").eq("thread_id", activeId).order("created_at", { ascending: true });
      setMessages((data as Msg[]) ?? []);
      setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }), 50);
    };
    load();
    const ch = supabase
      .channel(`sup-inb-${activeId}-${Math.random().toString(36).slice(2, 6)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages", filter: `thread_id=eq.${activeId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [activeId]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeId || !text.trim()) return;
    const { error } = await supabase.from("support_messages").insert({
      thread_id: activeId, sender_id: user.id, sender_role: "support", content: text.trim(),
    });
    if (error) toast.error(error.message);
    else { setText(""); loadThreads(); }
  };

  const aiSuggest = async () => {
    if (!activeId) return;
    setAiBusy(true);
    try {
      const t = threads.find((x) => x.id === activeId);
      const recent = messages.slice(-8);
      const { data, error } = await supabase.functions.invoke("support-ai", {
        body: { messages: recent.map((m) => ({ sender_role: m.sender_role, content: m.content })), businessName: t?.business },
      });
      if (error) throw error;
      if (data?.reply) setText(data.reply);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI failed");
    } finally {
      setAiBusy(false);
    }
  };

  const close = async () => {
    if (!activeId) return;
    await supabase.from("support_threads").update({ status: "closed" }).eq("id", activeId);
    loadThreads();
  };

  if (loading || !isSupportAdmin) return null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><LifeBuoy className="h-6 w-6" /> Support Inbox</h1>
        <p className="text-sm text-muted-foreground">Manage customer support threads from your account.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-[300px_1fr]">
        <Card className="max-h-[560px] overflow-auto p-2">
          {threads.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No support threads yet.</p>
          ) : (
            <ul className="space-y-1">
              {threads.map((t) => (
                <li key={t.id}>
                  <button onClick={() => setActiveId(t.id)} className={`w-full rounded-md p-2 text-left text-sm ${activeId === t.id ? "bg-accent" : "hover:bg-accent/50"}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{t.business}</span>
                      <Badge variant={t.status === "open" ? "default" : "secondary"} className="text-[10px]">{t.status}</Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground">{formatDistanceToNow(new Date(t.last_message_at), { addSuffix: true })}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="flex h-[560px] flex-col">
          <div ref={scrollRef} className="flex-1 overflow-auto p-4 space-y-3">
            {!activeId ? (
              <p className="text-center text-sm text-muted-foreground">Select a thread.</p>
            ) : messages.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground">No messages yet.</p>
            ) : (
              messages.map((m) => {
                const isSupport = m.sender_role === "support";
                const isAi = m.sender_role === "ai";
                const right = isSupport;
                return (
                  <div key={m.id} className={`flex ${right ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${right ? "bg-primary text-primary-foreground" : isAi ? "bg-accent" : "bg-muted"}`}>
                      <div className="mb-1 text-[10px] font-medium uppercase opacity-70">
                        {isSupport ? "You (support)" : isAi ? <span className="inline-flex items-center gap-1"><Sparkles className="h-3 w-3" /> AI</span> : "Business"}
                      </div>
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {activeId && (
            <form onSubmit={send} className="flex gap-2 border-t p-3">
              <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply to the business…" />
              <Button type="button" variant="outline" size="icon" onClick={aiSuggest} disabled={aiBusy} title="AI draft">
                <Sparkles className="h-4 w-4" />
              </Button>
              <Button type="submit" size="icon" disabled={!text.trim()}><Send className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="sm" onClick={close}>Close</Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
