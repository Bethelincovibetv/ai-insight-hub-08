import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Bell, ExternalLink } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { format } from "date-fns";

export const Route = createFileRoute("/notifications/$id")({
  component: () => (
    <AppShell>
      <NotificationDetail />
    </AppShell>
  ),
});

interface Notif {
  id: string;
  title: string;
  body: string | null;
  image_url?: string | null;

  audience: string;
  recipient_user_id: string | null;
  created_by: string | null;
  created_at: string;
}

// Best-effort: from a notification's title, where should the "View source" CTA take the user?
function sourceLinkFor(n: Notif): { to: string; label: string } | null {
  const t = (n.title || "").toLowerCase();
  if (t.startsWith("new order")) return { to: "/orders", label: "View orders" };
  if (t.startsWith("support replied") || t.startsWith("new support message"))
    return { to: "/chat", label: "Open support chat" };
  if (t.startsWith("new feedback") || t.includes("feedback"))
    return { to: "/feedback", label: "Open feedback" };
  if (t.startsWith("subscription")) return { to: "/subscription", label: "Open subscription" };
  if (t.startsWith("new payment claim")) return { to: "/admin/subscriptions", label: "Open subscriptions" };
  return null;
}

function NotificationDetail() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [n, setN] = useState<Notif | null>(null);
  const [senderName, setSenderName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (data) {
        setN(data as Notif);
        // Mark as read
        await supabase
          .from("notification_reads")
          .upsert({ notification_id: data.id, user_id: user.id }, { onConflict: "notification_id,user_id" });
        if (data.created_by) {
          const { data: prof } = await supabase
            .from("profiles")
            .select("full_name,business_name")
            .eq("id", data.created_by)
            .maybeSingle();
          if (prof) setSenderName(prof.business_name ?? prof.full_name ?? null);
        }
      }
      setLoading(false);
    })();
  }, [id, user]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!n) {
    return (
      <div className="space-y-4 max-w-2xl">
        <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/notifications" })}>
          <ArrowLeft className="mr-1 h-4 w-4" /> Back
        </Button>
        <Card className="p-6 text-center text-muted-foreground">
          Notification not found.
        </Card>
      </div>
    );
  }

  const isAdminMessage = n.audience === "all" || (!n.recipient_user_id && !!n.created_by);
  const link = sourceLinkFor(n);

  return (
    <div className="space-y-4 max-w-2xl">
      <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/notifications" })}>
        <ArrowLeft className="mr-1 h-4 w-4" /> Back to notifications
      </Button>

      <Card className="overflow-hidden">
        <div
          className="p-5 text-primary-foreground"
          style={{ background: "var(--gradient-primary)" }}
        >
          <div className="flex items-center gap-2 text-xs uppercase tracking-wide opacity-90">
            <Bell className="h-3.5 w-3.5" />
            {isAdminMessage ? "Announcement" : "Notification"}
          </div>
          <h1 className="mt-2 text-xl font-bold sm:text-2xl">{n.title}</h1>
          <p className="mt-1 text-xs opacity-80">
            {format(new Date(n.created_at), "PPpp")}
            {senderName ? ` • from ${senderName}` : ""}
          </p>
        </div>

        {n.image_url && (
          <img
            src={n.image_url}
            alt={n.title}
            className="max-h-[60vh] w-full border-b object-contain bg-muted/30"
          />
        )}

        <div className="p-5">
          {n.body ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
              {n.body}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">No additional details.</p>
          )}
        </div>


        {link && (
          <div className="border-t bg-muted/30 p-4">
            <Button asChild className="w-full sm:w-auto">
              <Link to={link.to}>
                <ExternalLink className="mr-1.5 h-4 w-4" /> {link.label}
              </Link>
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
