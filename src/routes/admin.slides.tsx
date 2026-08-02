import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Trash2, Upload, Plus, ArrowUp, ArrowDown } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/slides")({ component: AdminSlides });

interface Slide {
  id: string;
  image_url: string;
  title: string | null;
  subtitle: string | null;
  link_url: string | null;
  active: boolean;
  sort_order: number;
}

function AdminSlides() {
  const [slides, setSlides] = useState<Slide[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({ title: "", subtitle: "", link_url: "", image_url: "" });

  const load = async () => {
    const { data } = await supabase
      .from("dashboard_slides")
      .select("id, image_url, title, subtitle, link_url, active, sort_order")
      .order("sort_order", { ascending: true });
    setSlides((data ?? []) as Slide[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) return toast.error("Please choose an image file");
    if (file.size > 8 * 1024 * 1024) return toast.error("Image must be smaller than 8MB");
    setUploading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) throw new Error("You must be signed in to upload");
      // Storage policies require the first folder to be the uploader's id.
      const path = `${uid}/slides/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]/g, "-")}`;
      const { error } = await supabase.storage.from("product-images").upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("product-images").getPublicUrl(path);
      setForm((f) => ({ ...f, image_url: data.publicUrl }));
      toast.success("Image uploaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const addSlide = async () => {
    if (!form.image_url) return toast.error("Upload an image or paste an image URL first");
    const { error } = await supabase.from("dashboard_slides").insert({
      image_url: form.image_url,
      title: form.title || null,
      subtitle: form.subtitle || null,
      link_url: form.link_url || null,
      sort_order: slides.length,
      active: true,
    });
    if (error) return toast.error(error.message);
    setForm({ title: "", subtitle: "", link_url: "", image_url: "" });
    toast.success("Slide added");
    load();
  };

  const patch = async (id: string, values: Partial<Slide>) => {
    const { error } = await supabase.from("dashboard_slides").update(values).eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("dashboard_slides").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Slide removed");
    load();
  };

  const move = async (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= slides.length) return;
    const a = slides[i];
    const b = slides[j];
    await supabase.from("dashboard_slides").update({ sort_order: b.sort_order }).eq("id", a.id);
    await supabase.from("dashboard_slides").update({ sort_order: a.sort_order }).eq("id", b.id);
    load();
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Dashboard Slides</h1>
          <p className="text-sm text-muted-foreground">
            Promo banners shown at the top of every user dashboard.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Add a slide</CardTitle>
            <CardDescription>Upload a wide image (about 1600×600) for best results.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Title</Label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div>
                <Label>Subtitle</Label>
                <Input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
              </div>
              <div>
                <Label>Link (optional)</Label>
                <Input
                  placeholder="https://…"
                  value={form.link_url}
                  onChange={(e) => setForm({ ...form, link_url: e.target.value })}
                />
              </div>
              <div>
                <Label>Image URL</Label>
                <Input
                  placeholder="https://…"
                  value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                <Upload className="h-4 w-4" />
                {uploading ? "Uploading…" : "Upload image"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) upload(f);
                  }}
                />
              </label>
              {form.image_url && (
                <img src={form.image_url} alt="Preview" className="h-12 w-24 rounded object-cover" />
              )}
              <Button onClick={addSlide} disabled={uploading}>
                <Plus className="mr-2 h-4 w-4" /> Add slide
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Slides</CardTitle>
            <CardDescription>Toggle, reorder or delete. Changes are live immediately.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : slides.length === 0 ? (
              <p className="text-sm text-muted-foreground">No slides yet.</p>
            ) : (
              slides.map((s, i) => (
                <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                  <img src={s.image_url} alt={s.title ?? "Slide"} className="h-14 w-24 rounded object-cover" />
                  <div className="min-w-[160px] flex-1">
                    <p className="font-medium">{s.title ?? "Untitled"}</p>
                    <p className="truncate text-xs text-muted-foreground">{s.subtitle ?? "—"}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" onClick={() => move(i, -1)} aria-label="Move up">
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => move(i, 1)} aria-label="Move down">
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                  </div>
                  <Switch checked={s.active} onCheckedChange={(v) => patch(s.id, { active: v })} />
                  <Button variant="ghost" size="icon" onClick={() => remove(s.id)} aria-label="Delete slide">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
