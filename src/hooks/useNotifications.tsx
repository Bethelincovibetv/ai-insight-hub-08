import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface Notification {
  id: string;
  title: string;
  body: string | null;
  audience: string;
  recipient_user_id: string | null;
  created_at: string;
  read?: boolean;
}

/** Ask the browser for Notification permission once. Safe in all environments. */
async function ensurePushPermission() {
  try {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "default") {
      await Notification.requestPermission();
    }
  } catch {
    /* ignore */
  }
}

function showBrowserNotification(title: string, body: string | null) {
  try {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    const n = new Notification(title, {
      body: body ?? undefined,
      icon: "/favicon.ico",
      tag: "tracksales-notification",
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    /* ignore */
  }
}

export function useNotifications() {
  const { user } = useAuth();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const seenIds = useRef<Set<string>>(new Set());
  const isFirstLoad = useRef(true);

  const load = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const { data: notifs, error } = await supabase
        .from("notifications")
        .select("*")
        .or(`audience.eq.all,recipient_user_id.eq.${user.id}`)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      const { data: reads } = await supabase
        .from("notification_reads")
        .select("notification_id")
        .eq("user_id", user.id);
      const readSet = new Set((reads ?? []).map((r) => r.notification_id));
      const next = (notifs ?? []).map((n) => ({ ...n, read: readSet.has(n.id) }));
      // Track every id we've seen so realtime INSERTs only fire once.
      next.forEach((n) => seenIds.current.add(n.id));
      setItems(next);
    } catch (e) {
      console.error("Failed to load notifications", e);
      setItems([]);
    } finally {
      setLoading(false);
      isFirstLoad.current = false;
    }
  };

  useEffect(() => {
    load();
    if (!user) return;
    ensurePushPermission();

    const channelName = `notif-bell-${user.id}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase.channel(channelName);
    channel
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications" },
        (payload) => {
          const n = payload.new as Notification;
          // Filter on the client because Postgres publication has no row filter for OR.
          const forMe =
            n.audience === "all" ||
            n.recipient_user_id === user.id ||
            n.recipient_user_id === null;
          if (!forMe) return;
          if (seenIds.current.has(n.id)) return;
          seenIds.current.add(n.id);

          // Facebook-style live toast
          toast(n.title, {
            description: n.body ?? undefined,
            duration: 6000,
          });
          showBrowserNotification(n.title, n.body);

          setItems((prev) => [{ ...n, read: false }, ...prev].slice(0, 50));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const markRead = async (id: string) => {
    if (!user) return;
    await supabase.from("notification_reads").upsert({ notification_id: id, user_id: user.id });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllRead = async () => {
    if (!user) return;
    const unread = items.filter((n) => !n.read);
    if (unread.length === 0) return;
    await supabase
      .from("notification_reads")
      .upsert(unread.map((n) => ({ notification_id: n.id, user_id: user.id })));
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const unreadCount = items.filter((n) => !n.read).length;

  return { items, loading, unreadCount, markRead, markAllRead, refresh: load };
}
