import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export function useSubscription() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [activeUntil, setActiveUntil] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("inactive");

  useEffect(() => {
    let cancelled = false;
    if (!user) { setLoading(false); return; }
    (async () => {
      const { data } = await supabase
        .from("subscriptions")
        .select("status, active_until")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      setStatus(data?.status ?? "inactive");
      setActiveUntil(data?.active_until ?? null);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [user]);

  const isActive = status === "active" && !!activeUntil && new Date(activeUntil) > new Date();
  return { loading, isActive, status, activeUntil };
}
