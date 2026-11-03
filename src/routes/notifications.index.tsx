import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Send, Bell, ChevronRight, Search, Trash2, MailOpen, Mail, CheckCheck, Volume2, VolumeX } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useAdmin";
import { useNotifications } from "@/hooks/useNotifications";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/notifications/")({
  head: () => ({
    meta: [
      { title: "Notifications | Track Sales AI" },
      {
        name: "description",
        content:
          "Every alert in one place — orders, support replies, appointments and announcements from Track Sales AI.",
      },
      { property: "og:title", content: "Notifications | Track Sales AI" },
      {
        property: "og:description",
        content: "Manage, search and clear your Track Sales AI notifications.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <AppShell>
      <NotificationsPage />
    </AppShell>
  ),
  errorComponent: ({ error }) => (
    <AppShell>
      <div className="rounded-lg border bg-card p-6">
        <h2 className="font-semibold">Couldn't load notifications</h2>
        <p className="mt-2 text-sm text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p>
      </div>
    </AppShell>
  ),
});

type Filter = "all" | "unread" | "read";

function NotificationsPage() {
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();
  const {
    items,
    markRead,
    markUnread,
    markAllRead,
    remove,
    removeAll,
    unreadCount,
    refresh,
    soundEnabled,
    setSoundEnabled,
    playTestSound,
  } = useNotifications();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter((n) => {
      if (filter === "unread" && n.read) return false;
      if (filter === "read" && !n.read) return false;
      if (!needle) return true;
      return (
        n.title.toLowerCase().includes(needle) || (n.body ?? "").toLowerCase().includes(needle)
      );
    });
  }, [items, q, filter]);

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
    setTitle("");
    setBody("");
    refresh();
  };

  const tabs: { id: Filter; label: string; count?: number }[] = [
    { id: "all", label: "All", count: items.length },
    { id: "unread", label: "Unread", count: unreadCount },
    { id: "read", label: "Read", count: items.length - unreadCount },
  ];

  return (
    <div className="space-y-5">
      <div
        className="relative overflow-hidden rounded-3xl p-5 text-primary-foreground shadow-lg"
        style={{ background: "var(--gradient-primary)" }}
      >
        <div className="absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20 backdrop-blur">
            <Bell className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
            <p className="mt-0.5 text-sm text-primary-foreground/85">
              {unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"}
            </p>
          </div>
        </div>
        <div className="relative mt-4">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search notifications…"
            className="h-11 rounded-full border-0 bg-card pl-10 text-foreground shadow-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="-mx-1 flex flex-1 gap-2 overflow-x-auto px-1 pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                filter === t.id
                  ? "border-transparent bg-primary text-primary-foreground"
                  : "bg-card text-foreground hover:bg-accent"
              }`}
            >
              {t.label}
              {typeof t.count === "number" && (
                <span className="opacity-70">{t.count}</span>
              )}
            </button>
          ))}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const next = !soundEnabled;
            setSoundEnabled(next);
            if (next) {
              playTestSound();
              toast.success("Notification sound enabled");
            } else {
              toast.info("Notification sound muted");
            }
          }}
          className={soundEnabled ? "border-primary/40 bg-primary/5 text-primary" : ""}
          title="Toggle notification chime sound"
        >
          {soundEnabled ? (
            <>
              <Volume2 className="mr-1.5 h-4 w-4 text-primary" /> Sound on
            </>
          ) : (
            <>
              <VolumeX className="mr-1.5 h-4 w-4 text-muted-foreground" /> Sound off
            </>
          )}
        </Button>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={markAllRead}>
            <CheckCheck className="mr-1.5 h-4 w-4" /> Mark all read
          </Button>
        )}
        {items.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={() => {
              if (confirm("Clear all notifications from your inbox?")) removeAll();
            }}
          >
            <Trash2 className="mr-1.5 h-4 w-4" /> Clear all
          </Button>
        )}
      </div>

      {isAdmin && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Send platform notification</h2>
          <form onSubmit={onSend} className="space-y-3">
            <div>
              <Label>Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="New feature released"
                required
              />
            </div>
            <div>
              <Label>Message</Label>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Details..."
              />
            </div>
            <Button type="submit">
              <Send className="mr-1 h-4 w-4" /> Send to all businesses
            </Button>
          </form>
        </Card>
      )}

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary">
              <Bell className="h-5 w-5" />
            </span>
            <p className="font-medium">
              {items.length === 0 ? "No notifications yet" : "Nothing matches this view"}
            </p>
            <p className="text-sm text-muted-foreground">
              Orders, support replies, appointments and announcements land here.
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {filtered.map((n) => (
              <li
                key={n.id}
                className={`group flex items-start gap-3 p-4 transition-colors hover:bg-accent/50 ${
                  n.read ? "" : "bg-primary/5"
                }`}
              >
                <button
                  onClick={() => open(n.id, n.read)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className={`font-medium ${n.read ? "" : "text-primary"}`}>{n.title}</p>
                    {!n.read && (
                      <Badge className="h-5 px-1.5 text-[10px]">New</Badge>
                    )}
                  </div>
                  {n.body && (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{n.body}</p>
                  )}
                  {n.image_url && (
                    <img
                      src={n.image_url}
                      alt={n.title}
                      loading="lazy"
                      className="mt-2 max-h-32 rounded-lg border object-cover"
                    />
                  )}

                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                  </p>
                </button>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={n.read ? "Mark as unread" : "Mark as read"}
                    onClick={() => (n.read ? markUnread(n.id) : markRead(n.id))}
                  >
                    {n.read ? <Mail className="h-4 w-4" /> : <MailOpen className="h-4 w-4" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    aria-label="Delete notification"
                    onClick={() => remove(n.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
