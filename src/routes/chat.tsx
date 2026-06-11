import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, LifeBuoy, Sparkles } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/chat")({
  component: () => <AppShell><CustomerSupport /></AppShell>,
});

interface Thread { id: string; subject: string; status: string; last_message_at: string }
interface Msg { id: string; thread_id: string; sender_id: string; sender_role: string; content: string; created_at: string }

function CustomerSupport() {
  const { user } = useAuth();
  const [thread, setThread] = useState<Thread | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      // Get or create thread for this owner
      const { data: existing } = await supabase
        .from("support_threads")
        .select("*")
        .eq("owner_id", user.id)
        .order("last_message_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (existing) {
        setThread(existing as Thread);
      } else {
        const { data: created, error } = await supabase
          .from("support_threads")
          .insert({ owner_id: user.id, subject: "Support" })
          .select()
          .single();
        if (error) { toast.error(error.message); return; }
        setThread(created as Thread);
      }
    })();
  }, [user]);

  useEffect(() => {
    if (!thread) return;
    const load = async () => {
      const { data } = await supabase
        .from("support_messages")
        .select("*")
        .eq("thread_id", thread.id)
        .order("created_at", { ascending: true });
      setMessages((data as Msg[]) ?? []);
      setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }), 50);
    };
    load();
    const ch = supabase
      .channel(`support-${thread.id}-${Math.random().toString(36).slice(2, 6)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages", filter: `thread_id=eq.${thread.id}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [thread]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !thread || !text.trim()) return;
    const content = text.trim();
    setText("");
    const { error } = await supabase.from("support_messages").insert({
      thread_id: thread.id, sender_id: user.id, sender_role: "business", content,
    });
    if (error) { toast.error(error.message); return; }
    // ask AI to draft a quick reply
    setAiBusy(true);
    try {
      const recent = [...messages.slice(-6), { sender_role: "business", content } as Msg];
      const { data: profile } = await supabase.from("profiles").select("business_name,full_name").eq("id", user.id).maybeSingle();
      const { data, error: fnErr } = await supabase.functions.invoke("support-ai", {
        body: { messages: recent.map((m) => ({ sender_role: m.sender_role, content: m.content })), businessName: profile?.business_name ?? profile?.full_name },
      });
      if (fnErr) throw fnErr;
      if (data?.reply) {
        await supabase.from("support_messages").insert({
          thread_id: thread.id, sender_id: user.id, sender_role: "ai", content: data.reply,
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><LifeBuoy className="h-6 w-6" /> Customer Support</h1>
        <p className="text-sm text-muted-foreground">Ask anything about Track Sales AI. An AI assistant replies instantly, and a human support admin will follow up if needed.</p>
      </div>
      <Card className="flex h-[560px] flex-col overflow-hidden">
        <div ref={scrollRef} className="flex-1 overflow-auto p-4 space-y-2" style={{ background: "#ECE5DD" }}>
          {messages.length === 0 ? (
            <p className="text-center text-sm text-slate-700">Send your first message — our AI assistant will reply right away.</p>
          ) : (
            messages.map((m) => {
              const mine = m.sender_role === "business";
              const isAi = m.sender_role === "ai";
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3 py-2 text-sm shadow text-slate-900 ${mine ? "rounded-tr-sm" : "rounded-tl-sm bg-white"}`}
                    style={mine ? { background: "#DCF8C6" } : undefined}
                  >
                    {!mine && (
                      <div className="mb-1 flex items-center gap-1 text-[10px] font-medium uppercase opacity-70">
                        {isAi ? <><Sparkles className="h-3 w-3" /> AI assistant</> : "Support"}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    <p className="mt-1 text-right text-[10px] text-slate-500">{formatDistanceToNow(new Date(m.created_at), { addSuffix: true })}</p>
                  </div>
                </div>
              );
            })
          )}
          {aiBusy && <p className="text-center text-xs text-slate-600">AI is typing…</p>}
        </div>
        <form onSubmit={send} className="flex gap-2 border-t bg-card p-3">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Describe your question or issue…" />
          <Button type="submit" size="icon" disabled={!text.trim()}><Send className="h-4 w-4" /></Button>
        </form>
      </Card>
    </div>
  );
}
