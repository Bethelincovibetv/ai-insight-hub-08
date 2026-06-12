import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Upload, Loader2 } from "lucide-react";

export const Route = createFileRoute("/admin/landing")({ component: AdminLanding });

type HeroType = "youtube" | "image" | "video";

function AdminLanding() {
  const [type, setType] = useState<HeroType>("youtube");
  const [ytUrl, setYtUrl] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase
      .from("landing_settings")
      .select("hero_video_url, hero_media_url, hero_media_type")
      .eq("id", true)
      .maybeSingle()
      .then(({ data }) => {
        setType(((data?.hero_media_type as HeroType) ?? "youtube"));
        setYtUrl(data?.hero_video_url ?? "");
        setMediaUrl(data?.hero_media_url ?? "");
      });
  }, []);

  const save = async () => {
    setSaving(true);
    const payload = {
      hero_media_type: type,
      hero_video_url: type === "youtube" ? (ytUrl || null) : null,
      hero_media_url: type === "image" || type === "video" ? (mediaUrl || null) : null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("landing_settings").update(payload).eq("id", true);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Hero background updated");
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() ?? "bin";
      const path = `hero/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("product-images").upload(path, file, { upsert: true, contentType: file.type });
      if (error) throw error;
      const { data } = supabase.storage.from("product-images").getPublicUrl(path);
      setMediaUrl(data.publicUrl);
      setType(file.type.startsWith("video") ? "video" : "image");
      toast.success("Uploaded. Don't forget to Save.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally { setUploading(false); }
  };

  return (
    <AdminShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Landing Page</h1>
          <p className="text-sm text-muted-foreground">Choose what shows behind the hero on the homepage — a YouTube video, an uploaded video, or a still image.</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Hero background</CardTitle>
            <CardDescription>Pick a source and save. The homepage updates instantly.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(["youtube","image","video"] as HeroType[]).map((t) => (
                <Button key={t} size="sm" variant={type === t ? "default" : "outline"} onClick={() => setType(t)}>
                  {t === "youtube" ? "YouTube" : t === "image" ? "Image" : "Video file"}
                </Button>
              ))}
            </div>

            {type === "youtube" && (
              <div className="space-y-2">
                <Label htmlFor="yt">YouTube URL</Label>
                <Input id="yt" value={ytUrl} onChange={(e) => setYtUrl(e.target.value)} placeholder="https://youtu.be/..." />
              </div>
            )}

            {(type === "image" || type === "video") && (
              <div className="space-y-2">
                <Label>Media URL</Label>
                <Input value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} placeholder={type === "image" ? "https://.../hero.jpg" : "https://.../hero.mp4"} />
                <div className="flex items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept={type === "image" ? "image/*" : "video/*"}
                    hidden
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f); }}
                  />
                  <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
                    {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                    Upload {type}
                  </Button>
                </div>
                {mediaUrl && (type === "image"
                  ? <img src={mediaUrl} alt="Hero preview" className="mt-2 max-h-48 rounded-lg border" />
                  : <video src={mediaUrl} controls className="mt-2 max-h-48 rounded-lg border" />
                )}
              </div>
            )}

            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
