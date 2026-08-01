import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Send, Users2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/messages/")({
  component: () => (
    <AppShell>
      <Messages />
    </AppShell>
  ),
});

interface Peer {
  id: string;
  name: string;
  avatar: string | null;
  lastBody: string;
  lastAt: string;
  unread: number;
}

function Messages() {
  const { user } = useAuth();
  const [peers, setPeers] = useState<Peer[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("direct_messages")
      .select("*")
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
      .order("created_at", { ascending: false })
      .limit(500);
    const rows = data ?? [];
    const byPeer = new Map<string, { last: (typeof rows)[number]; unread: number }>();
    for (const m of rows) {
      const peerId = m.sender_id === user.id ? m.recipient_id : m.sender_id;
      const entry = byPeer.get(peerId);
      if (!entry) {
        byPeer.set(peerId, {
          last: m,
          unread: m.recipient_id === user.id && !m.read_at ? 1 : 0,
        });
      } else if (m.recipient_id === user.id && !m.read_at) {
        entry.unread += 1;
      }
    }
    const peerIds = Array.from(byPeer.keys());
    const { data: profs } = await supabase
      .from("profiles")
      .select("id,business_name,full_name,avatar_url")
      .in("id", peerIds.length ? peerIds : ["00000000-0000-0000-0000-000000000000"]);
    const pmap = new Map((profs ?? []).map((p) => [p.id, { name: p.business_name ?? p.full_name ?? "Member", avatar: p.avatar_url ?? null }]));
    const list: Peer[] = peerIds.map((pid) => {
      const e = byPeer.get(pid)!;
      const info = pmap.get(pid) ?? { name: "Member", avatar: null };
      return {
        id: pid,
        name: info.name,
        avatar: info.avatar,
        lastBody: e.last.body,
        lastAt: e.last.created_at,
        unread: e.unread,
      };
    });
    setPeers(list);
    setLoading(false);
  };

  useEffect(() => {
    load();
    if (!user) return;
    const ch = supabase
      .channel(`dm-inbox-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "direct_messages" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Send className="h-6 w-6" /> Messages
        </h1>
        <Button asChild variant="outline" size="sm" className="gap-1">
          <Link to="/connect"><Users2 className="h-4 w-4" /> Find people</Link>
        </Button>
      </div>
      <Card className="divide-y">
        {loading ? (
          <div className="flex justify-center p-6">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : peers.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            No conversations yet. <Link to="/connect" className="text-primary underline">Find people to chat with →</Link>
          </p>
        ) : (
          peers.map((p) => (
            <Link
              key={p.id}
              to="/messages/$userId"
              params={{ userId: p.id }}
              className="flex items-center gap-3 p-3 hover:bg-accent/50"
            >
              {p.avatar ? (
                <img src={p.avatar} alt={p.name} className="h-10 w-10 shrink-0 rounded-full object-cover" />
              ) : (
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {p.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{p.name}</span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {formatDistanceToNow(new Date(p.lastAt), { addSuffix: false })}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-muted-foreground">{p.lastBody}</span>
                  {p.unread > 0 && (
                    <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                      {p.unread}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          ))
        )}
      </Card>
    </div>
  );
}
