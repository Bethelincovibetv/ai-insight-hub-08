import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { playNotificationSound, notificationSound } from "@/lib/notification-sound";

export interface Notification {
  id: string;
  title: string;
  body: string | null;
  image_url?: string | null;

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

/** Fired whenever a new notification arrives so the bell can animate. */
export const NOTIFICATION_PING_EVENT = "tracksales:notification";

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
        .limit(100);
      if (error) throw error;
      const [{ data: reads }, { data: dismissed }] = await Promise.all([
        supabase.from("notification_reads").select("notification_id").eq("user_id", user.id),
        supabase.from("notification_dismissals").select("notification_id").eq("user_id", user.id),
      ]);
      const readSet = new Set((reads ?? []).map((r) => r.notification_id));
      const hiddenSet = new Set((dismissed ?? []).map((r) => r.notification_id));
      const next = (notifs ?? [])
        .filter((n) => !hiddenSet.has(n.id))
        .map((n) => ({ ...n, read: readSet.has(n.id) }));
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
            (n.audience === "all" && !n.recipient_user_id) || n.recipient_user_id === user.id;
          if (!forMe) return;
          if (seenIds.current.has(n.id)) return;
          seenIds.current.add(n.id);

          // Play notification chime
          playNotificationSound();

          // Facebook-style live toast
          toast(n.title, {
            description: n.body ?? undefined,
            duration: 6000,
          });
          showBrowserNotification(n.title, n.body);
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent(NOTIFICATION_PING_EVENT));
          }

          setItems((prev) => [{ ...n, read: false }, ...prev].slice(0, 100));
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
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await supabase
      .from("notification_reads")
      .upsert({ notification_id: id, user_id: user.id }, { onConflict: "notification_id,user_id" });
  };

  const markUnread = async (id: string) => {
    if (!user) return;
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: false } : n)));
    await supabase
      .from("notification_reads")
      .delete()
      .eq("notification_id", id)
      .eq("user_id", user.id);
  };

  const markAllRead = async () => {
    if (!user) return;
    const unread = items.filter((n) => !n.read);
    if (unread.length === 0) return;
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    await supabase
      .from("notification_reads")
      .upsert(
        unread.map((n) => ({ notification_id: n.id, user_id: user.id })),
        { onConflict: "notification_id,user_id" },
      );
  };

  /** Hide a notification for this user only (admins delete platform-wide elsewhere). */
  const remove = async (id: string) => {
    if (!user) return;
    setItems((prev) => prev.filter((n) => n.id !== id));
    const { error } = await supabase
      .from("notification_dismissals")
      .upsert({ notification_id: id, user_id: user.id }, { onConflict: "notification_id,user_id" });
    if (error) toast.error(error.message);
  };

  const removeAll = async () => {
    if (!user || items.length === 0) return;
    const rows = items.map((n) => ({ notification_id: n.id, user_id: user.id }));
    setItems([]);
    const { error } = await supabase
      .from("notification_dismissals")
      .upsert(rows, { onConflict: "notification_id,user_id" });
    if (error) toast.error(error.message);
  };

  const unreadCount = items.filter((n) => !n.read).length;

  const [soundEnabled, setSoundState] = useState(() => notificationSound.isEnabled());

  const setSoundEnabled = (enabled: boolean) => {
    notificationSound.setEnabled(enabled);
    setSoundState(enabled);
  };

  const playTestSound = () => {
    playNotificationSound();
  };

  return {
    items,
    loading,
    unreadCount,
    markRead,
    markUnread,
    markAllRead,
    remove,
    removeAll,
    refresh: load,
    soundEnabled,
    setSoundEnabled,
    playTestSound,
  };
}
