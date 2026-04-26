import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface FeatureFlag {
  feature_key: string;
  enabled: boolean;
  label: string;
  description: string | null;
}

interface Ctx {
  flags: Record<string, boolean>;
  features: FeatureFlag[];
  loading: boolean;
  isEnabled: (key: string) => boolean;
  refresh: () => Promise<void>;
  setFlag: (key: string, enabled: boolean) => Promise<void>;
}

const PlatformCtx = createContext<Ctx | undefined>(undefined);

export function PlatformSettingsProvider({ children }: { children: ReactNode }) {
  const [features, setFeatures] = useState<FeatureFlag[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const { data } = await supabase
      .from("platform_settings")
      .select("feature_key, enabled, label, description")
      .order("label");
    if (data) setFeatures(data as FeatureFlag[]);
    setLoading(false);
  };

  useEffect(() => {
    refresh();
    const channel = supabase
      .channel("platform_settings_changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "platform_settings" }, () => refresh())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const flags = features.reduce<Record<string, boolean>>((acc, f) => {
    acc[f.feature_key] = f.enabled;
    return acc;
  }, {});

  const isEnabled = (key: string) => flags[key] !== false; // default on if unknown

  const setFlag = async (key: string, enabled: boolean) => {
    await supabase.from("platform_settings").update({ enabled }).eq("feature_key", key);
    await refresh();
  };

  return (
    <PlatformCtx.Provider value={{ flags, features, loading, isEnabled, refresh, setFlag }}>
      {children}
    </PlatformCtx.Provider>
  );
}

export function usePlatformSettings() {
  const v = useContext(PlatformCtx);
  if (!v) throw new Error("usePlatformSettings must be used within PlatformSettingsProvider");
  return v;
}
