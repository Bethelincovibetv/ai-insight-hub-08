import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Reply, Send, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/messages/$userId")({
  component: () => (
    <AppShell>
      <DirectMessage />
    </AppShell>
  ),
});

interface DM {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  reply_to_id: string | null;
  read_at: string | null;
  created_at: string;
}

function DirectMessage() {
  const { userId } = Route.useParams();
  const { user } = useAuth();
  const [peer, setPeer] = useState<{ name: string; avatar: string | null } | null>(null);
  const [messages, setMessages] = useState<DM[]>([]);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<DM | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("direct_messages")
      .select("*")
      .or(`and(sender_id.eq.${user.id},recipient_id.eq.${userId}),and(sender_id.eq.${userId},recipient_id.eq.${user.id})`)
      .order("created_at", { ascending: true })
      .limit(500);
    setMessages((data ?? []) as DM[]);
    setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }), 60);
    // mark unread as read
    await supabase
      .from("direct_messages")
      .update({ read_at: new Date().toISOString() })
      .eq("recipient_id", user.id)
      .eq("sender_id", userId)
      .is("read_at", null);
  };

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("business_name,full_name,avatar_url")
        .eq("id", userId)
        .maybeSingle();
      setPeer({
        name: data?.business_name ?? data?.full_name ?? "Member",
        avatar: data?.avatar_url ?? null,
      });
    })();
  }, [userId]);

  useEffect(() => {
    load();
    if (!user) return;
    const ch = supabase
      .channel(`dm-${user.id}-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "direct_messages" }, (payload) => {
        const m = (payload.new ?? payload.old) as DM | undefined;
        if (!m) return;
        const ids = [m.sender_id, m.recipient_id];
        if (ids.includes(user.id) && ids.includes(userId)) load();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, userId]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !text.trim()) return;
    const body = text.trim();
    setText("");
    const { error } = await supabase.from("direct_messages").insert({
      sender_id: user.id,
      recipient_id: userId,
      body,
      reply_to_id: replyTo?.id ?? null,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    setReplyTo(null);
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Card className="flex h-[75vh] flex-col overflow-hidden p-0">
        <div className="flex items-center gap-2 border-b p-2">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/messages"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          {peer?.avatar ? (
            <img src={peer.avatar} alt={peer.name} className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div className="grid h-9 w-9 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {(peer?.name ?? "M").slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1 truncate text-sm font-semibold">{peer?.name}</div>
        </div>

        <div
          ref={scrollRef}
          className="flex-1 space-y-1.5 overflow-y-auto px-2 py-3 sm:px-4"
          style={{ background: "#ECE5DD" }}
        >
          {messages.length === 0 ? (
            <p className="pt-8 text-center text-sm text-slate-700">Say hi 👋</p>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === user?.id;
              const replied = m.reply_to_id ? messages.find((x) => x.id === m.reply_to_id) : null;
              return (
                <SwipeReplyRow key={m.id} onReply={() => setReplyTo(m)} mine={mine}>
                  <div className={cn("group flex w-full items-end gap-1", mine ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "relative max-w-[82%] rounded-2xl px-3 py-1.5 text-sm shadow-sm",
                        mine ? "rounded-tr-sm text-slate-900" : "rounded-tl-sm bg-white text-slate-900",
                      )}
                      style={mine ? { background: "#DCF8C6" } : undefined}
                    >
                      {replied && (
                        <div className="mb-1 rounded border-l-2 border-primary/60 bg-black/5 px-2 py-1 text-[11px]">
                          <div className="font-medium text-primary">
                            {replied.sender_id === user?.id ? "You" : peer?.name ?? "Them"}
                          </div>
                          <div className="line-clamp-2 opacity-80">{replied.body}</div>
                        </div>
                      )}
                      <p className="whitespace-pre-wrap break-words leading-snug">{m.body}</p>
                      <div className="mt-0.5 text-right text-[10px] text-slate-500">
                        {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTo(m)}
                      className="opacity-0 transition-opacity group-hover:opacity-100"
                      title="Reply"
                    >
                      <Reply className="h-3.5 w-3.5 text-slate-500" />
                    </button>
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
              <div className="font-medium text-primary">
                Replying to {replyTo.sender_id === user?.id ? "yourself" : peer?.name}
              </div>
              <div className="truncate text-muted-foreground">{replyTo.body}</div>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setReplyTo(null)}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}

        <form onSubmit={send} className="flex items-center gap-2 border-t p-2">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type a message"
            className="flex-1"
          />
          <Button type="submit" size="icon" disabled={!text.trim()}><Send className="h-4 w-4" /></Button>
        </form>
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
      onTouchStart={(e) => {
        startX.current = e.touches[0].clientX;
        fired.current = false;
      }}
      onTouchMove={(e) => {
        if (startX.current === null) return;
        const delta = e.touches[0].clientX - startX.current;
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
