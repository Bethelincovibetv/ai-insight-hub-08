import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Users2, MessageSquare, Pin, Megaphone, Plus, Filter } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { useIsAdmin } from "@/hooks/useAdmin";

export const Route = createFileRoute("/community/")({
  component: () => (
    <AppShell>
      <Community />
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
  reply_count: number;
  created_at: string;
  author?: { name: string; avatar: string | null; industry: string | null };
}

const INDUSTRIES = ["retail", "restaurant", "salon", "services", "salary_earner", "other"];
const CATEGORIES = ["experience", "question", "tip", "success", "help"];

function Community() {
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [industry, setIndustry] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [newCategory, setNewCategory] = useState<string>("experience");
  const [newIndustry, setNewIndustry] = useState<string>("");
  const [announcement, setAnnouncement] = useState(false);

  const load = async () => {
    const { data } = await supabase
      .from("community_threads")
      .select("*")
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200);
    const rows = (data ?? []) as Thread[];
    const authorIds = Array.from(new Set(rows.map((r) => r.author_id)));
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id,business_name,full_name,avatar_url,industry")
      .in("id", authorIds.length ? authorIds : ["00000000-0000-0000-0000-000000000000"]);
    const map = new Map(
      (profiles ?? []).map((p) => [
        p.id,
        { name: p.business_name ?? p.full_name ?? "Member", avatar: p.avatar_url ?? null, industry: p.industry ?? null },
      ]),
    );
    setThreads(rows.map((r) => ({ ...r, author: map.get(r.author_id) })));
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`community-threads`)
      .on("postgres_changes", { event: "*", schema: "public", table: "community_threads" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  const filtered = useMemo(() => {
    return threads.filter((t) => {
      if (industry !== "all" && (t.industry ?? "") !== industry) return false;
      if (category !== "all" && (t.category ?? "") !== category) return false;
      if (q && !(t.title.toLowerCase().includes(q.toLowerCase()) || t.body.toLowerCase().includes(q.toLowerCase()))) return false;
      return true;
    });
  }, [threads, industry, category, q]);

  const createThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!newTitle.trim() || !newBody.trim()) {
      toast.error("Add a title and body");
      return;
    }
    const { error } = await supabase.from("community_threads").insert({
      author_id: user.id,
      title: newTitle.trim(),
      body: newBody.trim(),
      category: newCategory,
      industry: newIndustry || null,
      pinned: isAdmin && announcement,
      is_announcement: isAdmin && announcement,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Posted to community");
    setNewTitle("");
    setNewBody("");
    setAnnouncement(false);
    setCreating(false);
    load();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Users2 className="h-6 w-6" /> Community
          </h1>
          <p className="text-sm text-muted-foreground">Share experiences, ask questions, and see updates from the team.</p>
        </div>
        <Button onClick={() => setCreating((v) => !v)} className="gap-1">
          <Plus className="h-4 w-4" /> Post
        </Button>
      </div>

      {creating && (
        <Card className="p-4">
          <form onSubmit={createThread} className="space-y-2">
            <Input placeholder="Title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
            <Textarea
              placeholder="Share your experience or question…"
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              rows={4}
            />
            <div className="grid grid-cols-2 gap-2">
              <Select value={newCategory} onValueChange={setNewCategory}>
                <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={newIndustry || "none"} onValueChange={(v) => setNewIndustry(v === "none" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Industry (optional)" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Any industry</SelectItem>
                  {INDUSTRIES.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {isAdmin && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={announcement} onChange={(e) => setAnnouncement(e.target.checked)} />
                Pin as team announcement
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
              <Button type="submit">Publish</Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Filter className="h-4 w-4" /> Filter
        </div>
        <Input placeholder="Search posts…" value={q} onChange={(e) => setQ(e.target.value)} className="sm:max-w-xs" />
        <Select value={industry} onValueChange={setIndustry}>
          <SelectTrigger className="sm:w-40"><SelectValue placeholder="Industry" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All industries</SelectItem>
            {INDUSTRIES.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="sm:w-40"><SelectValue placeholder="Category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
      </Card>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <p className="rounded border bg-card p-6 text-center text-sm text-muted-foreground">
            No posts yet. Be the first to share your experience!
          </p>
        ) : (
          filtered.map((t) => (
            <Link
              key={t.id}
              to="/community/$threadId"
              params={{ threadId: t.id }}
              className="block"
            >
              <Card className="p-4 transition-shadow hover:shadow-md">
                <div className="flex items-start gap-3">
                  {t.author?.avatar ? (
                    <img src={t.author.avatar} alt={t.author.name} className="h-10 w-10 shrink-0 rounded-full object-cover" />
                  ) : (
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                      {(t.author?.name ?? "M").slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {t.pinned && <Pin className="h-3.5 w-3.5 text-primary" />}
                      {t.is_announcement && (
                        <Badge className="bg-amber-500 text-white"><Megaphone className="mr-1 h-3 w-3" /> Team update</Badge>
                      )}
                      <span className="truncate text-sm font-semibold">{t.author?.name ?? "Member"}</span>
                      <span className="text-[11px] text-muted-foreground">
                        · {formatDistanceToNow(new Date(t.created_at), { addSuffix: true })}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold">{t.title}</h3>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{t.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                      {t.category && <Badge variant="secondary">{t.category}</Badge>}
                      {t.industry && <Badge variant="outline">{t.industry}</Badge>}
                      <span className="ml-auto flex items-center gap-1 text-muted-foreground">
                        <MessageSquare className="h-3.5 w-3.5" /> {t.reply_count}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
