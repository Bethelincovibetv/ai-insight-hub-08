import { useEffect, useState } from "react";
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

export function useNotifications() {
  const { user } = useAuth();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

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
      setItems((notifs ?? []).map((n) => ({ ...n, read: readSet.has(n.id) })));
    } catch (e) {
      console.error("Failed to load notifications", e);
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    if (!user) return;
    const channelName = `notif-bell-${user.id}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase.channel(channelName);
    channel
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, () => load())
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
