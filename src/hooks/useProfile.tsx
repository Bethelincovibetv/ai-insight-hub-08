import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAccess } from "@/hooks/useAccess";

export interface ProfileLite {
  industry: string | null;
  storefront_slug: string | null;
  business_name: string | null;
}

/**
 * Returns the BUSINESS profile that the current account belongs to.
 * - Owner: their own profile
 * - Staff: the assigned business owner's profile (so the staff sees their employer's brand)
 */
export function useProfile() {
  const { effectiveOwnerId, loading: accessLoading } = useAccess();
  const [profile, setProfile] = useState<ProfileLite | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (accessLoading) return;
    if (!effectiveOwnerId) {
      setProfile(null);
      setLoading(false);
      return;
    }
    supabase
      .from("profiles")
      .select("industry, storefront_slug, business_name")
      .eq("id", effectiveOwnerId)
      .maybeSingle()
      .then(({ data }) => {
        setProfile((data as ProfileLite) ?? null);
        setLoading(false);
      });
  }, [effectiveOwnerId, accessLoading]);

  return {
    profile,
    loading,
    isRestaurant: profile?.industry === "restaurant",
    isSalaryEarner: profile?.industry === "salary_earner",
  };
}
