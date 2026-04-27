import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Send, Bell } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/notifications")({ component: AdminNotifications });

function AdminNotifications() {
  const { user } = useAuth();
  const { items, refresh } = useNotifications();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const onSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    const { error } = await supabase.from("notifications").insert({
      title: title.trim(),
      body: body.trim() || null,
      audience: "all",
      created_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success("Sent to all businesses");
    setTitle(""); setBody("");
    refresh();
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Bell className="h-6 w-6" /> Platform Notifications</h1>
          <p className="text-sm text-muted-foreground">Broadcast announcements to every business on the platform.</p>
        </div>
        <Card className="p-5">
          <form onSubmit={onSend} className="space-y-3">
            <div><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
            <div><Label>Message</Label><Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} /></div>
            <Button type="submit"><Send className="mr-1 h-4 w-4" /> Send to all businesses</Button>
          </form>
        </Card>
        <Card>
          <div className="border-b p-4 font-semibold">Recent</div>
          {items.length === 0 ? (
            <p className="p-6 text-center text-muted-foreground">None yet.</p>
          ) : (
            <ul className="divide-y">
              {items.map((n) => (
                <li key={n.id} className="p-4">
                  <p className="font-medium">{n.title}</p>
                  {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </AdminShell>
  );
}
