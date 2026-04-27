import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Star, Send, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/feedback")({ component: AdminFeedback });

interface FB {
  id: string;
  user_id: string;
  category: string;
  rating: number | null;
  message: string;
  status: string;
  created_at: string;
  profile?: { full_name: string | null; business_name: string | null } | null;
  replies: { id: string; message: string; created_at: string; admin_id: string }[];
}

function AdminFeedback() {
  const { user } = useAuth();
  const [items, setItems] = useState<FB[]>([]);
  const [reply, setReply] = useState<Record<string, string>>({});

  const load = async () => {
    const [{ data: fb }, { data: profiles }, { data: replies }] = await Promise.all([
      supabase.from("feedback").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("profiles").select("id, full_name, business_name"),
      supabase.from("feedback_replies").select("*").order("created_at", { ascending: true }),
    ]);
    const pmap = new Map((profiles ?? []).map((p) => [p.id, { full_name: p.full_name, business_name: p.business_name }]));
    const rmap = new Map<string, FB["replies"]>();
    (replies ?? []).forEach((r) => {
      const arr = rmap.get(r.feedback_id) ?? [];
      arr.push(r);
      rmap.set(r.feedback_id, arr);
    });
    setItems((fb ?? []).map((f) => ({
      ...f,
      profile: pmap.get(f.user_id) ?? null,
      replies: rmap.get(f.id) ?? [],
    })) as FB[]);
  };
  useEffect(() => { load(); }, []);

  const onReply = async (id: string) => {
    if (!user) return;
    const msg = (reply[id] ?? "").trim();
    if (!msg) return;
    const { error } = await supabase.from("feedback_replies").insert({ feedback_id: id, admin_id: user.id, message: msg });
    if (error) return toast.error(error.message);
    await supabase.from("feedback").update({ status: "replied" }).eq("id", id);
    toast.success("Reply sent. User has been notified.");
    setReply((p) => ({ ...p, [id]: "" }));
    load();
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete this feedback?")) return;
    await supabase.from("feedback").delete().eq("id", id);
    load();
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Feedback & Support</h1>
          <p className="text-sm text-muted-foreground">All user feedback. Reply directly — users are notified instantly.</p>
        </div>
        {items.length === 0 ? (
          <Card className="p-6 text-center text-muted-foreground">No feedback yet.</Card>
        ) : (
          <div className="space-y-4">
            {items.map((f) => (
              <Card key={f.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>{f.category}</Badge>
                      <Badge variant="outline">{f.status}</Badge>
                      {f.rating != null && (
                        <span className="flex">
                          {Array.from({ length: f.rating }).map((_, i) => (
                            <Star key={i} className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                          ))}
                        </span>
                      )}
                    </div>
                    <Link to="/profile/$userId" params={{ userId: f.user_id }} className="text-sm font-semibold hover:underline">
                      {f.profile?.business_name || f.profile?.full_name || "Unknown user"}
                    </Link>
                    <p className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(f.created_at), { addSuffix: true })}</p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => onDelete(f.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
                <p className="whitespace-pre-wrap text-sm">{f.message}</p>

                {f.replies.length > 0 && (
                  <div className="space-y-2 rounded-md border bg-muted/40 p-3">
                    {f.replies.map((r) => (
                      <div key={r.id} className="text-sm">
                        <div className="text-xs font-semibold text-primary">Support reply • {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</div>
                        <p className="whitespace-pre-wrap">{r.message}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <Textarea
                    rows={2}
                    placeholder="Write a reply to this user..."
                    value={reply[f.id] ?? ""}
                    onChange={(e) => setReply((p) => ({ ...p, [f.id]: e.target.value }))}
                  />
                  <Button size="sm" onClick={() => onReply(f.id)}>
                    <Send className="mr-1 h-4 w-4" /> Send reply
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
