import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppShell } from "@/components/AppShell";
import { SupportChat } from "@/components/SupportChat";
import { useAccess } from "@/hooks/useAccess";
import { LifeBuoy } from "lucide-react";

export const Route = createFileRoute("/support-inbox")({
  component: () => (
    <AppShell>
      <SupportInbox />
    </AppShell>
  ),
});

function SupportInbox() {
  const { isSupportAdmin, loading } = useAccess();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !isSupportAdmin) navigate({ to: "/dashboard" });
  }, [loading, isSupportAdmin, navigate]);

  if (loading || !isSupportAdmin) return null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <LifeBuoy className="h-6 w-6 text-primary" /> Support Inbox
        </h1>
        <p className="text-sm text-muted-foreground">Chat with every business that needs your help.</p>
      </div>
      <SupportChat agentRole="support" />
    </div>
  );
}
