import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Facebook, Instagram, Linkedin, Youtube, Twitter, Music2 } from "lucide-react";

interface SocialLink {
  platform: string;
  url: string;
  active: boolean;
}

const platformMeta: Record<string, { label: string; Icon: typeof Facebook; brand: string }> = {
  facebook: { label: "Facebook", Icon: Facebook, brand: "#1877F2" },
  instagram: { label: "Instagram", Icon: Instagram, brand: "#E4405F" },
  linkedin: { label: "LinkedIn", Icon: Linkedin, brand: "#0A66C2" },
  youtube: { label: "YouTube", Icon: Youtube, brand: "#FF0000" },
  twitter: { label: "X (Twitter)", Icon: Twitter, brand: "#000000" },
  tiktok: { label: "TikTok", Icon: Music2, brand: "#000000" },
};

export function useSocialLinks() {
  const [links, setLinks] = useState<SocialLink[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    supabase
      .from("social_links")
      .select("platform, url, active")
      .eq("active", true)
      .then(({ data }) => {
        setLinks((data ?? []).filter((l) => l.url));
        setLoading(false);
      });
  }, []);
  return { links, loading };
}

interface Props {
  variant?: "card" | "inline" | "footer";
  heading?: string;
  subheading?: string;
}

export function SocialFollow({
  variant = "card",
  heading = "Follow us",
  subheading = "Stay in the loop — tips, updates, and stories from real businesses.",
}: Props) {
  const { links } = useSocialLinks();
  if (links.length === 0) return null;

  const buttons = (
    <div className="flex flex-wrap items-center justify-center gap-3">
      {links.map((l) => {
        const meta = platformMeta[l.platform];
        if (!meta) return null;
        const { Icon, label, brand } = meta;
        return (
          <a
            key={l.platform}
            href={l.url}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={`Follow us on ${label}`}
            className="group flex h-11 w-11 items-center justify-center rounded-full text-white shadow-md transition-transform hover:scale-110 hover:shadow-lg"
            style={{ backgroundColor: brand }}
          >
            <Icon className="h-5 w-5" />
          </a>
        );
      })}
    </div>
  );

  if (variant === "inline" || variant === "footer") {
    return (
      <div className="flex flex-col items-center gap-3">
        {heading && <p className="text-sm font-medium text-foreground">{heading}</p>}
        {buttons}
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-3xl rounded-3xl border bg-card p-8 text-center shadow-sm">
      <h2 className="text-2xl font-bold tracking-tight md:text-3xl">{heading}</h2>
      {subheading && <p className="mt-2 text-sm text-muted-foreground">{subheading}</p>}
      <div className="mt-6">{buttons}</div>
    </section>
  );
}

export const socialPlatformMeta = platformMeta;
