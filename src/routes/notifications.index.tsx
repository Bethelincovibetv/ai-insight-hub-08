import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Send, Bell, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useAdmin";
import { useNotifications } from "@/hooks/useNotifications";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/notifications/")({
  component: () => (
    <AppShell>
      <NotificationsPage />
    </AppShell>
  ),
  errorComponent: ({ error }) => (
    <AppShell>
      <div className="rounded-lg border bg-card p-6">
        <h2 className="font-semibold">Couldn't load notifications</h2>
        <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
      </div>
    </AppShell>
  ),
});

function NotificationsPage() {
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();
  const { items, markRead, markAllRead, unreadCount, refresh } = useNotifications();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const open = (id: string, read?: boolean) => {
    if (!read) markRead(id);
    navigate({ to: "/notifications/$id", params: { id } });
  };

  const onSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    const { error } = await supabase.from("notifications").insert({
      title: title.trim(),
      body: body.trim() || null,
      audience: "all",
      created_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success("Notification sent to all users");
    setTitle(""); setBody("");
    refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Bell className="h-6 w-6" /> Notifications</h1>
          <p className="text-sm text-muted-foreground">{unreadCount} unread</p>
        </div>
        {unreadCount > 0 && <Button variant="outline" onClick={markAllRead}>Mark all read</Button>}
      </div>

      {isAdmin && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Send platform notification</h2>
          <form onSubmit={onSend} className="space-y-3">
            <div>
              <Label>Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New feature released" required />
            </div>
            <div>
              <Label>Message</Label>
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Details..." />
            </div>
            <Button type="submit"><Send className="mr-1 h-4 w-4" /> Send to all businesses</Button>
          </form>
        </Card>
      )}

      <Card>
        {items.length === 0 ? (
          <p className="p-6 text-center text-muted-foreground">No notifications.</p>
        ) : (
          <ul className="divide-y">
            {items.map((n) => (
              <li
                key={n.id}
                className={`cursor-pointer p-4 hover:bg-accent/50 ${n.read ? "" : "bg-accent/30"}`}
                onClick={() => open(n.id, n.read)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{n.title}</p>
                    {n.body && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{n.body}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {!n.read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
