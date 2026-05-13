import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface StaffMembership {
  id: string;
  owner_id: string;
  role: "manager" | "staff" | "viewer";
  allowed_features: string[];
}

interface AccessContextValue {
  loading: boolean;
  isAdmin: boolean;
  isSupportAdmin: boolean;
  subscriptionStatus: string;
  activeUntil: string | null;
  isSubscriptionActive: boolean;
  // Staff context: present when current user is a member of someone else's business
  staffMembership: StaffMembership | null;
  isStaff: boolean;
  /** The user_id whose data this account operates against. For owners and admins this is auth.uid(); for staff this is the business owner. */
  effectiveOwnerId: string | null;
  /** Returns true when the current user can access the given feature key. Owners + admins always pass. */
  canUseFeature: (key: string | null | undefined) => boolean;
}

const AccessContext = createContext<AccessContextValue | undefined>(undefined);

export function AccessProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSupportAdmin, setIsSupportAdmin] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState("inactive");
  const [activeUntil, setActiveUntil] = useState<string | null>(null);
  const [staffMembership, setStaffMembership] = useState<StaffMembership | null>(null);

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
      setStaffMembership(null);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", user.id),
      supabase
        .from("subscriptions")
        .select("status, active_until")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("business_members")
        .select("id, owner_id, role, allowed_features")
        .eq("member_user_id", user.id)
        .eq("active", true)
        .maybeSingle(),
    ]).then(([rolesResult, subscriptionResult, memResult]) => {
      if (cancelled) return;
      const roles = (rolesResult.data ?? []).map((r) => r.role);
      setIsAdmin(roles.includes("admin"));
      setIsSupportAdmin(roles.includes("admin") || roles.includes("support_admin"));
      setSubscriptionStatus(subscriptionResult.data?.status ?? "inactive");
      setActiveUntil(subscriptionResult.data?.active_until ?? null);
      const mem = memResult.data as StaffMembership | null;
      // Owner of own business has owner_id === user.id; treat that as not-staff.
      setStaffMembership(mem && mem.owner_id !== user.id ? mem : null);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  const value = useMemo<AccessContextValue>(() => {
    const isSubscriptionActive =
      subscriptionStatus === "active" && !!activeUntil && new Date(activeUntil) > new Date();

    const isStaff = !!staffMembership;
    const canUseFeature = (key: string | null | undefined) => {
      if (!key) return true;
      if (isAdmin) return true;
      if (!isStaff) return true; // owner — gating happens via platform_settings only
      // managers always have everything
      if (staffMembership?.role === "manager") return true;
      return staffMembership?.allowed_features?.includes(key) ?? false;
    };

    return {
      loading,
      isAdmin,
      isSupportAdmin,
      subscriptionStatus,
      activeUntil,
      isSubscriptionActive,
      staffMembership,
      isStaff,
      canUseFeature,
    };
  }, [activeUntil, isAdmin, isSupportAdmin, loading, staffMembership, subscriptionStatus]);

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess() {
  const ctx = useContext(AccessContext);
  if (!ctx) throw new Error("useAccess must be used within AccessProvider");
  return ctx;
}
