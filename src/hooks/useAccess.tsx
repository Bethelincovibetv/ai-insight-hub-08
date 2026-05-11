import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface AccessContextValue {
  loading: boolean;
  isAdmin: boolean;
  isSupportAdmin: boolean;
  subscriptionStatus: string;
  activeUntil: string | null;
  isSubscriptionActive: boolean;
}

const AccessContext = createContext<AccessContextValue | undefined>(undefined);

export function AccessProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState("inactive");
  const [activeUntil, setActiveUntil] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      setLoading(true);
      return () => {
        cancelled = true;
      };
    }

    if (!user) {
      setIsAdmin(false);
      setSubscriptionStatus("inactive");
      setActiveUntil(null);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    Promise.all([
      supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle(),
      supabase
        .from("subscriptions")
        .select("status, active_until")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]).then(([adminResult, subscriptionResult]) => {
      if (cancelled) return;
      setIsAdmin(!!adminResult.data);
      setSubscriptionStatus(subscriptionResult.data?.status ?? "inactive");
      setActiveUntil(subscriptionResult.data?.active_until ?? null);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  const value = useMemo(() => {
    const isSubscriptionActive =
      subscriptionStatus === "active" && !!activeUntil && new Date(activeUntil) > new Date();

    return {
      loading,
      isAdmin,
      subscriptionStatus,
      activeUntil,
      isSubscriptionActive,
    };
  }, [activeUntil, isAdmin, loading, subscriptionStatus]);

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess() {
  const ctx = useContext(AccessContext);
  if (!ctx) throw new Error("useAccess must be used within AccessProvider");
  return ctx;
}
