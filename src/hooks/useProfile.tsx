import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface ProfileLite {
  industry: string | null;
  storefront_slug: string | null;
  business_name: string | null;
}

export function useProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<ProfileLite | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    supabase.from("profiles").select("industry, storefront_slug, business_name").eq("id", user.id).maybeSingle()
      .then(({ data }) => {
        setProfile((data as ProfileLite) ?? null);
        setLoading(false);
      });
  }, [user]);

  return { profile, loading, isRestaurant: profile?.industry === "restaurant" };
}
