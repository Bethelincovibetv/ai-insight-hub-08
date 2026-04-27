import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "@/components/AdminShell";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/settings")({ component: AdminSettings });

function AdminSettings() {
  const { features, setFlag, loading } = usePlatformSettings();

  const onToggle = async (key: string, v: boolean) => {
    try { await setFlag(key, v); toast.success(`${key} ${v ? "enabled" : "disabled"}`); }
    catch { toast.error("Failed to update"); }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Platform Settings</h1>
          <p className="text-sm text-muted-foreground">Toggle features on/off for all users instantly.</p>
        </div>
        <Card>
          <CardHeader><CardTitle>Features</CardTitle><CardDescription>Changes apply in real time.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            {loading ? <p className="text-sm text-muted-foreground">Loading…</p> : features.map((f) => (
              <div key={f.feature_key} className="flex items-start justify-between gap-4 rounded-lg border p-4">
                <div className="space-y-0.5">
                  <Label className="text-base">{f.label}</Label>
                  {f.description && <p className="text-sm text-muted-foreground">{f.description}</p>}
                </div>
                <Switch checked={f.enabled} onCheckedChange={(v) => onToggle(f.feature_key, v)} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
