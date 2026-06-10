import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/landing")({ component: AdminLanding });

function AdminLanding() {
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from("landing_settings")
      .select("hero_video_url")
      .eq("id", true)
      .maybeSingle()
      .then(({ data }) => setUrl(data?.hero_video_url ?? ""));
  }, []);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("landing_settings")
      .update({ hero_video_url: url || null, updated_at: new Date().toISOString() })
      .eq("id", true);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Hero video updated");
  };

  return (
    <AdminShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Landing Page</h1>
          <p className="text-sm text-muted-foreground">Manage what shows on the public homepage.</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Hero YouTube video</CardTitle>
            <CardDescription>
              Paste a YouTube link (e.g. https://youtu.be/abc123 or https://www.youtube.com/watch?v=abc123).
              Leave empty to show the default image.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Label htmlFor="yt">YouTube URL</Label>
            <Input id="yt" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtu.be/..." />
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
