import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "@/components/AdminShell";
import { SupportChat } from "@/components/SupportChat";
import { LifeBuoy } from "lucide-react";

export const Route = createFileRoute("/admin/support")({ component: AdminSupport });

function AdminSupport() {
  return (
    <AdminShell>
      <div className="space-y-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <LifeBuoy className="h-6 w-6 text-primary" /> Customer Support Inbox
          </h1>
          <p className="text-sm text-muted-foreground">
            WhatsApp-style conversations with every business messaging your team.
          </p>
        </div>
        <SupportChat agentRole="admin" />
      </div>
    </AdminShell>
  );
}
