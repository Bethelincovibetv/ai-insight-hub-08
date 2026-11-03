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
  /** True when the active access is the free 1-month trial (not a paid subscription). */
  isOnFreeTrial: boolean;
  /** ISO end of the free trial window (30 days after the owner's account was created). */
  trialEndsAt: string | null;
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
  const [ownerCreatedAt, setOwnerCreatedAt] = useState<string | null>(null);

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
      setOwnerCreatedAt(null);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    (async () => {
      const [rolesResult, memResult] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase
          .from("business_members")
          .select("id, owner_id, role, allowed_features")
          .eq("member_user_id", user.id)
          .eq("active", true)
          .maybeSingle(),
      ]);
      if (cancelled) return;
      const roles = (rolesResult.data ?? []).map((r) => r.role);
      const mem = memResult.data as StaffMembership | null;
      const staff = mem && mem.owner_id !== user.id ? mem : null;
      const subUserId = staff?.owner_id ?? user.id;
      const [subscriptionResult, { data: profileData }] = await Promise.all([
        staff
          ? supabase.rpc("get_business_subscription", { _owner_id: subUserId })
          : supabase.from("subscriptions").select("status, active_until").eq("user_id", subUserId).maybeSingle(),
        supabase.from("profiles").select("created_at").eq("id", subUserId).maybeSingle(),
      ]);
      if (cancelled) return;
      const rawSub = subscriptionResult.data as unknown;
      const subscriptionData = (Array.isArray(rawSub) ? (rawSub[0] ?? null) : rawSub) as
        | { status: string; active_until: string | null }
        | null;
      setIsAdmin(roles.includes("admin"));
      setIsSupportAdmin(roles.includes("admin") || roles.includes("support_admin"));
      setSubscriptionStatus(subscriptionData?.status ?? "inactive");
      setActiveUntil(subscriptionData?.active_until ?? null);
      setStaffMembership(staff);
      setOwnerCreatedAt(profileData?.created_at ?? user.created_at ?? null);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  const value = useMemo<AccessContextValue>(() => {
    const paidActive =
      subscriptionStatus === "active" && !!activeUntil && new Date(activeUntil) > new Date();

    // Free 1-month trial: 30 days from owner's account creation.
    const trialEndsAt = ownerCreatedAt
      ? new Date(new Date(ownerCreatedAt).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
      : null;
    const trialActive = !paidActive && !!trialEndsAt && new Date(trialEndsAt) > new Date();
    const isSubscriptionActive = paidActive || trialActive;

    const isStaff = !!staffMembership;
    const canUseFeature = (key: string | null | undefined) => {
      if (!key) return true;
      if (isAdmin) return true;
      if (!isStaff) return true;
      if (staffMembership?.role === "manager") return true;
      return staffMembership?.allowed_features?.includes(key) ?? false;
    };

    return {
      loading,
      isAdmin,
      isSupportAdmin,
      subscriptionStatus: paidActive ? subscriptionStatus : trialActive ? "trialing" : subscriptionStatus,
      activeUntil,
      isSubscriptionActive,
      isOnFreeTrial: trialActive,
      trialEndsAt,
      staffMembership,
      isStaff,
      effectiveOwnerId: staffMembership?.owner_id ?? user?.id ?? null,
      canUseFeature,
    };
  }, [activeUntil, isAdmin, isSupportAdmin, loading, ownerCreatedAt, staffMembership, subscriptionStatus, user]);

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess() {
  const ctx = useContext(AccessContext);
  if (!ctx) throw new Error("useAccess must be used within AccessProvider");
  return ctx;
}
