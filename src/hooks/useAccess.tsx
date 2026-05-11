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
  const [isSupportAdmin, setIsSupportAdmin] = useState(false);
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
      setIsSupportAdmin(false);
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
        .eq("user_id", user.id),
      supabase
        .from("subscriptions")
        .select("status, active_until")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]).then(([rolesResult, subscriptionResult]) => {
      if (cancelled) return;
      const roles = (rolesResult.data ?? []).map((r) => r.role);
      setIsAdmin(roles.includes("admin"));
      setIsSupportAdmin(roles.includes("admin") || roles.includes("support_admin"));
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
      isSupportAdmin,
      subscriptionStatus,
      activeUntil,
      isSubscriptionActive,
    };
  }, [activeUntil, isAdmin, isSupportAdmin, loading, subscriptionStatus]);

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess() {
  const ctx = useContext(AccessContext);
  if (!ctx) throw new Error("useAccess must be used within AccessProvider");
  return ctx;
}
