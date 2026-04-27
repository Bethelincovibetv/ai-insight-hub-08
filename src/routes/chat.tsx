import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, MessageCircle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/chat")({
  component: () => <AppShell><Chat /></AppShell>,
});

interface Member { user_id: string; email: string; role: string; }
interface Msg { id: string; sender_id: string; recipient_id: string; content: string; created_at: string; }

function Chat() {
  const { user } = useAuth();
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      // determine business owner (self or my owner)
      const { data: link } = await supabase.from("business_members").select("owner_id").eq("member_user_id", user.id).eq("active", true).maybeSingle();
      const owner = link?.owner_id ?? user.id;
      setOwnerId(owner);

      // load owner profile + active members
      const { data: bm } = await supabase.from("business_members").select("member_user_id, member_email, role").eq("owner_id", owner).eq("active", true);
      const list: Member[] = [];
      // include owner if I'm a member
      if (owner !== user.id) {
        const { data: ownerProfile } = await supabase.from("profiles").select("full_name, business_name").eq("id", owner).maybeSingle();
        list.push({ user_id: owner, email: ownerProfile?.business_name || ownerProfile?.full_name || "Owner", role: "owner" });
      }
      (bm ?? []).forEach((m) => {
        if (m.member_user_id && m.member_user_id !== user.id) {
          list.push({ user_id: m.member_user_id, email: m.member_email, role: m.role });
        }
      });
      setMembers(list);
      if (list[0]) setActiveId(list[0].user_id);
    })();
  }, [user]);

  useEffect(() => {
    if (!user || !ownerId || !activeId) return;
    const load = async () => {
      const { data } = await supabase
        .from("team_messages")
        .select("*")
        .eq("owner_id", ownerId)
        .or(`and(sender_id.eq.${user.id},recipient_id.eq.${activeId}),and(sender_id.eq.${activeId},recipient_id.eq.${user.id})`)
        .order("created_at", { ascending: true })
        .limit(200);
      setMessages((data as Msg[]) ?? []);
      setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }), 50);
    };
    load();
    const ch = supabase
      .channel(`chat-${user.id}-${activeId}-${Math.random().toString(36).slice(2, 6)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "team_messages", filter: `owner_id=eq.${ownerId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user, ownerId, activeId]);

  const onSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ownerId || !activeId || !text.trim()) return;
    const { error } = await supabase.from("team_messages").insert({
      owner_id: ownerId, sender_id: user.id, recipient_id: activeId, content: text.trim(),
    });
    if (error) return toast.error(error.message);
    setText("");
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><MessageCircle className="h-6 w-6" /> Team Chat</h1>
        <p className="text-sm text-muted-foreground">Real-time messaging with your business team.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <Card className="p-2">
          {members.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No teammates yet. Invite members from the Team page.</p>
          ) : (
            <ul className="space-y-1">
              {members.map((m) => (
                <li key={m.user_id}>
                  <button
                    onClick={() => setActiveId(m.user_id)}
                    className={`w-full rounded-md p-2 text-left text-sm ${activeId === m.user_id ? "bg-accent" : "hover:bg-accent/50"}`}
                  >
                    <div className="font-medium truncate">{m.email}</div>
                    <div className="text-xs capitalize text-muted-foreground">{m.role}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="flex h-[500px] flex-col">
          <div ref={scrollRef} className="flex-1 overflow-auto p-4 space-y-3">
            {!activeId ? (
              <p className="text-center text-sm text-muted-foreground">Select a teammate to start chatting.</p>
            ) : messages.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground">No messages yet. Say hello!</p>
            ) : (
              messages.map((m) => {
                const mine = m.sender_id === user?.id;
                return (
                  <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                      <p className="whitespace-pre-wrap">{m.content}</p>
                      <p className={`mt-1 text-[10px] opacity-70`}>{formatDistanceToNow(new Date(m.created_at), { addSuffix: true })}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {activeId && (
            <form onSubmit={onSend} className="flex gap-2 border-t p-3">
              <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message..." />
              <Button type="submit" size="icon"><Send className="h-4 w-4" /></Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
