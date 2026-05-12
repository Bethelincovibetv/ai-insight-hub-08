import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { socialPlatformMeta } from "@/components/SocialFollow";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/social-links")({ component: AdminSocialLinks });

interface Row {
  platform: string;
  url: string;
  active: boolean;
}

function AdminSocialLinks() {
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState<string | null>(null);

  const load = async () => {
    const { data } = await supabase.from("social_links").select("platform, url, active").order("platform");
    setRows((data ?? []) as Row[]);
  };
  useEffect(() => {
    load();
  }, []);

  const save = async (r: Row) => {
    setSaving(r.platform);
    const { error } = await supabase
      .from("social_links")
      .update({ url: r.url, active: r.active })
      .eq("platform", r.platform);
    setSaving(null);
    if (error) toast.error(error.message);
    else toast.success(`${r.platform} updated`);
  };

  const updateRow = (platform: string, patch: Partial<Row>) => {
    setRows((prev) => prev.map((r) => (r.platform === platform ? { ...r, ...patch } : r)));
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Social media links</h1>
          <p className="text-sm text-muted-foreground">
            Add the URLs of your social profiles. Any link you turn on will appear in the landing page footer with its real brand icon.
          </p>
        </div>

        <div className="grid gap-4">
          {rows.map((r) => {
            const meta = socialPlatformMeta[r.platform];
            const Icon = meta?.Icon;
            return (
              <Card key={r.platform}>
                <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-3">
                  {Icon && (
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: meta.brand }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                  )}
                  <div className="flex-1">
                    <CardTitle className="text-base">{meta?.label ?? r.platform}</CardTitle>
                    <CardDescription className="text-xs">
                      Paste your full profile URL.
                    </CardDescription>
                  </div>
                  <Switch
                    checked={r.active}
                    onCheckedChange={(v) => updateRow(r.platform, { active: v })}
                  />
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <Label className="text-xs">URL</Label>
                    <Input
                      value={r.url}
                      onChange={(e) => updateRow(r.platform, { url: e.target.value })}
                      placeholder={`https://${r.platform}.com/yourbrand`}
                    />
                  </div>
                  <Button size="sm" onClick={() => save(r)} disabled={saving === r.platform}>
                    {saving === r.platform ? "Saving…" : "Save"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </AdminShell>
  );
}
