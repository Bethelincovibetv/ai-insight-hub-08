import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Send, Pin, Megaphone, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { useIsAdmin } from "@/hooks/useAdmin";

export const Route = createFileRoute("/community/$threadId")({
  component: () => (
    <AppShell>
      <ThreadDetail />
    </AppShell>
  ),
});

interface Thread {
  id: string;
  author_id: string;
  title: string;
  body: string;
  category: string | null;
  industry: string | null;
  pinned: boolean;
  is_announcement: boolean;
  created_at: string;
}
interface Reply {
  id: string;
  thread_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author?: { name: string; avatar: string | null };
}

function ThreadDetail() {
  const { threadId } = Route.useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();
  const [thread, setThread] = useState<Thread | null>(null);
  const [author, setAuthor] = useState<{ name: string; avatar: string | null } | null>(null);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    const { data: t } = await supabase.from("community_threads").select("*").eq("id", threadId).maybeSingle();
    if (!t) {
      toast.error("Post not found");
      return;
    }
    setThread(t as Thread);
    const [{ data: authorP }, { data: r }] = await Promise.all([
      supabase.from("profiles").select("business_name,full_name,avatar_url").eq("id", (t as Thread).author_id).maybeSingle(),
      supabase.from("community_replies").select("*").eq("thread_id", threadId).order("created_at", { ascending: true }),
    ]);
    setAuthor(
      authorP
        ? { name: authorP.business_name ?? authorP.full_name ?? "Member", avatar: authorP.avatar_url ?? null }
        : { name: "Member", avatar: null },
    );
    const rows = (r ?? []) as Reply[];
    const ids = Array.from(new Set(rows.map((x) => x.author_id)));
    const { data: profs } = await supabase
      .from("profiles")
      .select("id,business_name,full_name,avatar_url")
      .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    const map = new Map((profs ?? []).map((p) => [p.id, { name: p.business_name ?? p.full_name ?? "Member", avatar: p.avatar_url ?? null }]));
    setReplies(rows.map((x) => ({ ...x, author: map.get(x.author_id) })));
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`thread-${threadId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "community_replies", filter: `thread_id=eq.${threadId}` },
        () => load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !text.trim()) return;
    const { error } = await supabase
      .from("community_replies")
      .insert({ thread_id: threadId, author_id: user.id, body: text.trim() });
    if (error) {
      toast.error(error.message);
      return;
    }
    setText("");
  };

  const del = async () => {
    if (!thread) return;
    if (!confirm("Delete this post?")) return;
    const { error } = await supabase.from("community_threads").delete().eq("id", thread.id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    navigate({ to: "/community" });
  };

  if (!thread) {
    return (
      <div className="flex justify-center p-8">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/community"><ArrowLeft className="mr-1 h-4 w-4" /> Back to community</Link>
      </Button>
      <Card className="p-4">
        <div className="mb-3 flex items-start gap-3">
          {author?.avatar ? (
            <img src={author.avatar} alt={author.name} className="h-10 w-10 shrink-0 rounded-full object-cover" />
          ) : (
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
              {(author?.name ?? "M").slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {thread.pinned && <Pin className="h-4 w-4 text-primary" />}
              {thread.is_announcement && <Megaphone className="h-4 w-4 text-amber-600" />}
              <span className="text-sm font-semibold">{author?.name ?? "Member"}</span>
              <span className="text-[11px] text-muted-foreground">
                · {formatDistanceToNow(new Date(thread.created_at), { addSuffix: true })}
              </span>
            </div>
            <h1 className="mt-1 text-xl font-bold">{thread.title}</h1>
          </div>
          {(isAdmin || thread.author_id === user?.id) && (
            <Button variant="ghost" size="icon" onClick={del} title="Delete">
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
        <p className="whitespace-pre-wrap text-sm">{thread.body}</p>
      </Card>

      <Card className="space-y-3 p-4">
        <div className="text-sm font-semibold">{replies.length} {replies.length === 1 ? "reply" : "replies"}</div>
        <div className="space-y-3">
          {replies.map((r) => (
            <div key={r.id} className="flex items-start gap-2">
              {r.author?.avatar ? (
                <img src={r.author.avatar} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
              ) : (
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">
                  {(r.author?.name ?? "M").slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1 rounded-2xl bg-muted px-3 py-2">
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="font-semibold text-foreground">{r.author?.name}</span>
                  <span>· {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</span>
                </div>
                <p className="mt-0.5 whitespace-pre-wrap text-sm">{r.body}</p>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={send} className="flex items-end gap-2 border-t pt-3">
          <Textarea
            placeholder="Write a reply…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            className="flex-1"
          />
          <Button type="submit" disabled={!text.trim()}><Send className="h-4 w-4" /></Button>
        </form>
      </Card>
    </div>
  );
}
