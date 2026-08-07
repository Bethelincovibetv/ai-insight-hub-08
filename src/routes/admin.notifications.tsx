import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BulkActionBar } from "@/components/BulkActionBar";
import { useSelection } from "@/hooks/useSelection";
import { Send, Bell, Search, Trash2, Megaphone, User, Loader2, ImagePlus, Sparkles, X } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { generateNotificationFlyer } from "@/lib/flyer.functions";

export const Route = createFileRoute("/admin/notifications")({
  component: AdminNotifications,
});

interface Row {
  id: string;
  title: string;
  body: string | null;
  audience: string;
  recipient_user_id: string | null;
  created_at: string;
  image_url?: string | null;
}

function AdminNotifications() {
  const { user } = useAuth();
  const { isEnabled } = usePlatformSettings();
  const imagesEnabled = isEnabled("notification_images");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);

  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) toast.error(error.message);
    setRows((data ?? []) as Row[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (type === "broadcast" && r.audience !== "all") return false;
      if (type === "direct" && r.audience === "all") return false;
      if (from && new Date(r.created_at) < new Date(from)) return false;
      if (to && new Date(r.created_at) > new Date(`${to}T23:59:59`)) return false;
      if (!needle) return true;
      return (
        r.title.toLowerCase().includes(needle) || (r.body ?? "").toLowerCase().includes(needle)
      );
    });
  }, [rows, q, type, from, to]);

  const ids = useMemo(() => filtered.map((r) => r.id), [filtered]);
  const sel = useSelection(ids);

  const uploadDataUrl = async (dataUrl: string) => {
    if (!user) return null;
    const blob = await (await fetch(dataUrl)).blob();
    const path = `${user.id}/notifications/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
    const { error } = await supabase.storage.from("product-images").upload(path, blob, {
      contentType: blob.type || "image/png",
      upsert: false,
    });
    if (error) {
      toast.error(error.message);
      return null;
    }
    return supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
  };

  const onPickImage = async (file?: File | null) => {
    if (!file) return;
    setImageBusy(true);
    try {
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read that image"));
        reader.readAsDataURL(file);
      });
      const url = await uploadDataUrl(dataUrl);
      if (url) setImageUrl(url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setImageBusy(false);
    }
  };

  const onGenerateFlyer = async () => {
    if (!title.trim()) return toast.error("Add a title first");
    setImageBusy(true);
    try {
      const { b64 } = await generateNotificationFlyer({ data: { title, body } });
      const url = await uploadDataUrl(`data:image/png;base64,${b64}`);
      if (url) {
        setImageUrl(url);
        toast.success("Flyer generated");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not generate the flyer");
    } finally {
      setImageBusy(false);
    }
  };

  const onSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    const { error } = await supabase.from("notifications").insert({
      title: title.trim(),
      body: body.trim() || null,
      image_url: imagesEnabled ? imageUrl : null,
      audience: "all",
      created_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success("Sent to all businesses");
    setTitle("");
    setBody("");
    setImageUrl(null);
    load();
  };


  const removeMany = async (target: string[]) => {
    if (target.length === 0) return;
    const { error } = await supabase.from("notifications").delete().in("id", target);
    if (error) return toast.error(error.message);
    setRows((prev) => prev.filter((r) => !target.includes(r.id)));
    sel.clear();
    toast.success(`Deleted ${target.length} notification${target.length > 1 ? "s" : ""}`);
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Bell className="h-6 w-6 text-primary" /> Notification Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Broadcast announcements and manage every notification on the platform.
          </p>
        </div>

        <Card className="p-5">
          <form onSubmit={onSend} className="space-y-3">
            <div>
              <Label>Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div>
              <Label>Message</Label>
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} />
            </div>

            {imagesEnabled && (
              <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Image / flyer (optional)
                </Label>
                {imageUrl ? (
                  <div className="relative w-fit">
                    <img src={imageUrl} alt="Notification image preview" className="max-h-48 rounded-lg border" />
                    <Button
                      type="button"
                      size="icon"
                      variant="secondary"
                      className="absolute -right-2 -top-2 h-7 w-7 rounded-full"
                      onClick={() => setImageUrl(null)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={imageBusy} asChild>
                      <label className="cursor-pointer">
                        <ImagePlus className="mr-1.5 h-4 w-4" /> Upload image
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => onPickImage(e.target.files?.[0])}
                        />
                      </label>
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={onGenerateFlyer} disabled={imageBusy}>
                      {imageBusy ? (
                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="mr-1.5 h-4 w-4" />
                      )}
                      Generate AI flyer
                    </Button>
                  </div>
                )}
              </div>
            )}

            <Button type="submit" className="w-full sm:w-auto">
              <Send className="mr-1.5 h-4 w-4" /> Send to all businesses
            </Button>

          </form>
        </Card>

        <Card className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search notifications…"
                className="pl-9"
              />
            </div>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger>
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="broadcast">Broadcast (all users)</SelectItem>
                <SelectItem value="direct">Direct (single user)</SelectItem>
              </SelectContent>
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[11px] text-muted-foreground">From</Label>
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">To</Label>
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                checked={sel.allSelected}
                onCheckedChange={() => sel.toggleAll()}
                aria-label="Select all"
              />
              <span>
                {filtered.length} shown · {sel.count} selected
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(q || type !== "all" || from || to) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setQ("");
                    setType("all");
                    setFrom("");
                    setTo("");
                  }}
                >
                  Clear filters
                </Button>
              )}
              <Button
                variant="destructive"
                size="sm"
                disabled={rows.length === 0}
                onClick={() => {
                  if (confirm(`Delete ALL ${rows.length} notifications? This cannot be undone.`))
                    removeMany(rows.map((r) => r.id));
                }}
              >
                <Trash2 className="mr-1.5 h-4 w-4" /> Delete all
              </Button>
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading notifications…
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-10 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary">
                <Bell className="h-5 w-5" />
              </span>
              <p className="font-medium">No notifications match</p>
              <p className="text-sm text-muted-foreground">
                Adjust the filters or send a new announcement.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {filtered.map((n) => (
                <li key={n.id} className="flex items-start gap-3 p-4 transition-colors hover:bg-accent/40">
                  <Checkbox
                    checked={sel.isSelected(n.id)}
                    onCheckedChange={() => sel.toggle(n.id)}
                    className="mt-1"
                    aria-label={`Select ${n.title}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{n.title}</p>
                      <Badge variant={n.audience === "all" ? "default" : "secondary"} className="gap-1">
                        {n.audience === "all" ? (
                          <>
                            <Megaphone className="h-3 w-3" /> Broadcast
                          </>
                        ) : (
                          <>
                            <User className="h-3 w-3" /> Direct
                          </>
                        )}
                      </Badge>
                    </div>
                    {n.body && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{n.body}</p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    onClick={() => removeMany([n.id])}
                    aria-label="Delete notification"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <BulkActionBar
        count={sel.count}
        onClear={sel.clear}
        onDelete={() => removeMany(sel.ids)}
        label="notification"
      />
    </AdminShell>
  );
}
