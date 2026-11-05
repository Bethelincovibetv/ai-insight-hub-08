import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CurrencySwitcher } from "@/components/CurrencySwitcher";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useAdmin";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";

import { Shield, Store, Sparkles, Copy, ExternalLink, LogOut, KeyRound, Code2 } from "lucide-react";
import { toast } from "sonner";
import { SaveSecurityAnswers } from "@/components/SecurityAnswers";

export const Route = createFileRoute("/settings")({
  component: () => (
    <AppShell>
      <Settings />
    </AppShell>
  ),
});

function Settings() {
  const { user, signOut } = useAuth();
  const { isEnabled } = usePlatformSettings();
  const storefrontEnabled = isEnabled("storefront");

  const { isAdmin } = useIsAdmin();
  const [profile, setProfile] = useState({
    full_name: "",
    business_name: "",
    phone: "",
    address: "",
    bio: "",
    job_title: "",
    avatar_url: "",
    industry: "",
    storefront_slug: "",
  });
  const [theme, setTheme] = useState<Record<string, string> | null>(null);
  const [genLoading, setGenLoading] = useState(false);
  const [settings, setSettings] = useState({
    email_notifications: true,
    push_notifications: true,
    timezone: "Africa/Lagos",
  });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [{ data: p }, { data: s }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("user_settings").select("*").eq("user_id", user.id).maybeSingle(),
      ]);
      if (p) {
        setProfile({
          full_name: p.full_name ?? "",
          business_name: p.business_name ?? "",
          phone: p.phone ?? "",
          address: p.address ?? "",
          bio: p.bio ?? "",
          job_title: p.job_title ?? "",
          avatar_url: p.avatar_url ?? "",
          industry: (p as { industry?: string }).industry ?? "",
          storefront_slug: (p as { storefront_slug?: string }).storefront_slug ?? "",
        });
        setTheme(((p as { storefront_theme?: Record<string, string> }).storefront_theme) ?? null);
      }
      if (s) setSettings({
        email_notifications: s.email_notifications,
        push_notifications: s.push_notifications,
        timezone: s.timezone,
      });
    })();
  }, [user]);

  const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

  const generateDesign = async () => {
    if (!user) return;
    if (!profile.industry) return toast.error("Select your industry first");
    if (profile.industry === "restaurant" && !profile.storefront_slug) return toast.error("Set a storefront link slug first");
    setGenLoading(true);
    // persist industry + slug so the storefront resolves
    await supabase.from("profiles").update({
      industry: profile.industry,
      storefront_slug: profile.storefront_slug || null,
    }).eq("id", user.id);
    try {
      const { data, error } = await supabase.functions.invoke("storefront-design", {
        body: { businessName: profile.business_name, bio: profile.bio, address: profile.address, industry: profile.industry },
      });
      if (error) throw error;
      if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
      const design = (data as { design: Record<string, string> }).design;
      if (!design) throw new Error("No design returned");
      setTheme(design);
      const { error: upErr } = await supabase.from("profiles").update({ storefront_theme: design }).eq("id", user.id);
      if (upErr) throw upErr;
      toast.success("Storefront design generated! Open your storefront to preview.");
    } catch (e) {
      console.error("storefront-design error", e);
      toast.error(e instanceof Error ? e.message : "Failed to generate design");
    } finally { setGenLoading(false); }
  };

  const saveProfile = async () => {
    if (!user) return;
    const slug = slugify(profile.storefront_slug || "");
    const { error } = await supabase
      .from("profiles")
      .update({ ...profile, storefront_slug: slug || null })
      .eq("id", user.id);
    if (error) {
      if (error.message.includes("storefront_slug")) {
        return toast.error("That storefront link is already taken. Please choose a different one.");
      }
      return toast.error(error.message);
    }
    toast.success("Profile updated");
  };

  const saveSettings = async () => {
    if (!user) return;
    const { error } = await supabase.from("user_settings").upsert({ user_id: user.id, ...settings });
    if (error) return toast.error(error.message);
    toast.success("Settings saved");
  };

  const onAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    const path = `${user.id}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
    if (error) return toast.error(error.message);
    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    setProfile((p) => ({ ...p, avatar_url: data.publicUrl }));
    await supabase.from("profiles").update({ avatar_url: data.publicUrl }).eq("id", user.id);
    toast.success("Avatar updated");
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <h1 className="text-2xl font-bold">Account Settings</h1>

      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Code2 className="h-5 w-5 text-primary" />
          <div>
            <p className="font-semibold">API access</p>
            <p className="text-xs text-muted-foreground">Manage integration keys and copy versioned API examples.</p>
          </div>
        </div>
        <Button asChild><Link to="/api">Open API access</Link></Button>
      </Card>

      {isAdmin && (
        <Card className="p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-primary" />
            <div>
              <p className="font-semibold">Admin Portal</p>
              <p className="text-xs text-muted-foreground">Manage users, subscriptions, support and platform settings.</p>
            </div>
          </div>
          <Button asChild><Link to="/admin">Open Admin</Link></Button>
        </Card>
      )}

      <Card className="p-5 space-y-4">
        <h2 className="font-semibold">Profile</h2>
        <div className="flex items-center gap-4">
          <Avatar className="h-20 w-20">
            <AvatarImage src={profile.avatar_url} />
            <AvatarFallback>{profile.full_name?.[0]?.toUpperCase() ?? "U"}</AvatarFallback>
          </Avatar>
          <div>
            <Label htmlFor="avatar" className="cursor-pointer text-sm text-primary underline">Change photo</Label>
            <Input id="avatar" type="file" accept="image/*" className="hidden" onChange={onAvatarUpload} />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Full name</Label><Input value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} /></div>
          <div><Label>Business name</Label><Input value={profile.business_name} onChange={(e) => setProfile({ ...profile, business_name: e.target.value })} /></div>
          <div><Label>Job title</Label><Input value={profile.job_title} onChange={(e) => setProfile({ ...profile, job_title: e.target.value })} /></div>
          <div><Label>Phone</Label><Input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label>Address</Label><Input value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label>Bio</Label><Textarea value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} /></div>
        </div>
        <Button onClick={saveProfile}>Save profile</Button>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Store className="h-5 w-5 text-primary" />
          <h2 className="font-semibold">Industry & Storefront</h2>
        </div>
        <div>
          <Label>What kind of business do you run?</Label>
          <Select
            value={profile.industry || ""}
            onValueChange={async (v) => {
              setProfile({ ...profile, industry: v });
              if (!user) return;
              const { error } = await supabase.from("profiles").update({ industry: v }).eq("id", user.id);
              if (error) toast.error("Could not save your category");
              else toast.success("Business category saved");
            }}
          >

            <SelectTrigger className="mt-1"><SelectValue placeholder="Select industry" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="retail">Retail / Shop</SelectItem>
              <SelectItem value="restaurant">Restaurant / Food</SelectItem>
              <SelectItem value="services">Services</SelectItem>
              <SelectItem value="salary_earner">Salary Earner / Employee</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {profile.industry === "restaurant" && storefrontEnabled && (
          <div className="space-y-3 border-t pt-4">
            <p className="text-sm text-muted-foreground">Get your own beautiful, AI-designed online storefront where customers can browse your menu and order directly. Share the link on WhatsApp, Instagram, or anywhere.</p>
            <div>
              <Label>Storefront link slug</Label>
              <div className="flex gap-2 mt-1">
                <span className="inline-flex items-center px-3 rounded-md border bg-muted text-xs text-muted-foreground">{typeof window !== "undefined" ? window.location.origin : ""}/r/</span>
                <Input value={profile.storefront_slug} onChange={(e) => setProfile({ ...profile, storefront_slug: slugify(e.target.value) })} placeholder={slugify(profile.business_name) || "my-restaurant"} />
              </div>
            </div>
            {profile.storefront_slug && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/r/${profile.storefront_slug}`); toast.success("Link copied!"); }}>
                  <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy link
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <a href={`/r/${profile.storefront_slug}`} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Open storefront
                  </a>
                </Button>
              </div>
            )}
            <Button onClick={generateDesign} disabled={genLoading} className="w-full sm:w-auto">
              <Sparkles className="h-4 w-4 mr-2" /> {genLoading ? "Designing..." : theme ? "Regenerate AI design" : "Generate AI storefront design"}
            </Button>
            {theme && (
              <div className="rounded-lg border p-3 bg-muted/30 text-xs space-y-1">
                <div className="flex items-center gap-2"><span className="font-medium">Tagline:</span> <span>{theme.tagline}</span></div>
                <div className="flex items-center gap-2"><span className="font-medium">Headline:</span> <span>{theme.heroHeadline}</span></div>
                <div className="flex items-center gap-2 pt-1">
                  {["primaryColor","accentColor","bgColor","textColor"].map(k => (
                    <div key={k} className="h-6 w-6 rounded border" style={{ background: theme[k] }} title={`${k}: ${theme[k]}`} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-4">
        <h2 className="font-semibold">Preferences</h2>
        <div>
          <Label>Currency</Label>
          <div className="mt-1"><CurrencySwitcher /></div>
        </div>
        <div className="flex items-center justify-between">
          <div><Label>Email notifications</Label><p className="text-xs text-muted-foreground">Receive updates by email.</p></div>
          <Switch checked={settings.email_notifications} onCheckedChange={(v) => setSettings({ ...settings, email_notifications: v })} />
        </div>
        <div className="flex items-center justify-between">
          <div><Label>Push notifications</Label><p className="text-xs text-muted-foreground">In-app notifications.</p></div>
          <Switch checked={settings.push_notifications} onCheckedChange={(v) => setSettings({ ...settings, push_notifications: v })} />
        </div>
        <div><Label>Timezone</Label><Input value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} /></div>
        <Button onClick={saveSettings}>Save preferences</Button>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" />
          <h2 className="font-semibold">Security questions</h2>
        </div>
        <SaveSecurityAnswers />
      </Card>

      <Card className="p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">Sign out</h2>
          <p className="text-xs text-muted-foreground">End your session on this device.</p>
        </div>
        <Button variant="destructive" onClick={signOut} className="w-full sm:w-auto">
          <LogOut className="mr-2 h-4 w-4" /> Log out
        </Button>
      </Card>
    </div>
  );
}
