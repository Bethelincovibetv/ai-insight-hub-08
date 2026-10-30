import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Code2, Copy, KeyRound, Plus, RotateCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

type ApiKeyRow = {
  id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

const endpointDocs = [
  { resource: "Products", path: "/api/public/v1/products", use: "List products or create a product." },
  { resource: "Customers", path: "/api/public/v1/customers", use: "List customers or create a customer." },
  { resource: "Expenses", path: "/api/public/v1/expenses", use: "List expenses or record an expense." },
  { resource: "Sales", path: "/api/public/v1/sales", use: "List sales or record a sale." },
];

export const Route = createFileRoute("/api")({
  head: () => ({
    meta: [
      { title: "API Access & Documentation — TrackSalesAI" },
      { name: "description", content: "Manage private TrackSalesAI API keys and view versioned integration documentation." },
      { property: "og:title", content: "API Access & Documentation — TrackSalesAI" },
      { property: "og:description", content: "Manage private API keys and integrate TrackSalesAI products, customers, expenses, and sales." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell><ApiAccessPage /></AppShell>,
});

function ApiAccessPage() {
  const { user } = useAuth();
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [keyName, setKeyName] = useState("");
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [apiOrigin, setApiOrigin] = useState("https://your-app.example");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadKeys = async () => {
    if (!user) return;
    const { data, error } = await supabase.from("api_keys")
      .select("id, name, key_prefix, created_at, last_used_at, revoked_at")
      .eq("user_id", user.id).order("created_at", { ascending: false });
    if (error) toast.error("Could not load API keys.");
    else setKeys((data ?? []) as ApiKeyRow[]);
    setLoading(false);
  };

  useEffect(() => {
    if (typeof window !== "undefined") setApiOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    void loadKeys();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const createKey = async () => {
    if (!user) return;
    const name = keyName.trim();
    if (!name || name.length > 80) {
      toast.error("Enter a key name of 1–80 characters.");
      return;
    }
    setSaving(true);
    setCreatedKey(null);
    try {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const token = `tsai_live_${btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")}`;
      const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
      const keyHash = Array.from(new Uint8Array(hashBuffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const { error } = await supabase.from("api_keys").insert({
        user_id: user.id,
        name,
        key_prefix: token.slice(0, 17),
        key_hash: keyHash,
      });
      if (error) throw error;
      setCreatedKey(token);
      setKeyName("");
      await loadKeys();
      toast.success("API key created. Copy it now; it will not be shown again.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create an API key.");
    } finally {
      setSaving(false);
    }
  };

  const revokeKey = async (id: string) => {
    const { error } = await supabase.from("api_keys").update({ revoked_at: new Date().toISOString() })
      .eq("id", id).eq("user_id", user?.id ?? "");
    if (error) toast.error("Could not revoke this key.");
    else {
      toast.success("API key revoked.");
      await loadKeys();
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied.`);
    } catch {
      toast.error("Clipboard access is unavailable in this browser.");
    }
  };

  const curlExample = (path: string) => `curl "${apiOrigin}${path}" \\
  -H "Authorization: Bearer YOUR_API_KEY"`;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-primary">Developer access</p>
        <h1 className="text-3xl font-bold">API access</h1>
        <p className="max-w-2xl text-muted-foreground">Create keys for integrations connected to your account. Each key only reads and changes your own business records.</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-primary" /> API keys</CardTitle>
          <CardDescription>Keys are shown once at creation. Store them securely and revoke any key you no longer use.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-2">
              <Label htmlFor="api-key-name">Key name</Label>
              <Input id="api-key-name" maxLength={80} value={keyName} onChange={(event) => setKeyName(event.target.value)} placeholder="e.g. Online store sync" />
            </div>
            <Button onClick={createKey} disabled={saving || !user || !keyName.trim()}>
              <Plus className="mr-2 h-4 w-4" /> {saving ? "Creating…" : "Create API key"}
            </Button>
          </div>

          {createdKey && (
            <div className="space-y-3 border-l-2 border-primary bg-primary/5 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">Copy your new key now</p>
                  <p className="text-sm text-muted-foreground">For security, the full key cannot be displayed again.</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => void copyText(createdKey, "API key")}><Copy className="mr-2 h-4 w-4" />Copy key</Button>
              </div>
              <code className="block break-all rounded-md bg-background p-3 text-sm">{createdKey}</code>
            </div>
          )}

          <div className="divide-y border-y">
            {loading ? <p className="py-4 text-sm text-muted-foreground">Loading keys…</p> : keys.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">No API keys created yet.</p>
            ) : keys.map((key) => (
              <div key={key.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-medium">{key.name}</p><Badge variant={key.revoked_at ? "secondary" : "default"}>{key.revoked_at ? "Revoked" : "Active"}</Badge></div>
                  <p className="font-mono text-xs text-muted-foreground">{key.key_prefix}… · Created {new Date(key.created_at).toLocaleDateString()}</p>
                  <p className="text-xs text-muted-foreground">{key.last_used_at ? `Last used ${new Date(key.last_used_at).toLocaleString()}` : "Not used yet"}</p>
                </div>
                {!key.revoked_at && <Button variant="outline" size="sm" onClick={() => void revokeKey(key.id)}><Trash2 className="mr-2 h-4 w-4" />Revoke</Button>}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <section className="space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold"><Code2 className="h-5 w-5 text-primary" /> Version 1 documentation</h2>
          <p className="mt-1 text-sm text-muted-foreground">Send your key as a bearer token. Requests and responses use JSON; list requests accept an optional <code>limit</code> from 1 to 100.</p>
        </div>
        <div className="divide-y border-y">
          {endpointDocs.map((endpoint) => (
            <article key={endpoint.path} className="grid gap-4 py-5 md:grid-cols-[0.8fr_1.2fr] md:items-center">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{endpoint.resource}</h3><Badge variant="outline">GET · POST</Badge></div>
                <p className="text-sm text-muted-foreground">{endpoint.use}</p>
                <code className="block break-all text-xs">{endpoint.path}</code>
              </div>
              <div className="relative">
                <pre className="overflow-x-auto rounded-md bg-muted p-4 pr-12 text-xs"><code>{curlExample(endpoint.path)}</code></pre>
                <Button variant="ghost" size="icon" className="absolute right-2 top-2" aria-label={`Copy ${endpoint.resource} example`} title="Copy example" onClick={() => void copyText(curlExample(endpoint.path), `${endpoint.resource} example`)}><Copy className="h-4 w-4" /></Button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Record data with POST</CardTitle>
          <CardDescription>Include a JSON body and the same Authorization header shown above.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <pre className="overflow-x-auto rounded-md bg-muted p-4 pr-12 text-xs"><code>{`curl -X POST "${apiOrigin}/api/public/v1/sales" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"quantity": 2, "unit_price": 25, "total": 50}'`}</code></pre>
            <Button variant="ghost" size="icon" className="absolute right-2 top-2" aria-label="Copy sale example" title="Copy example" onClick={() => void copyText(`curl -X POST "${apiOrigin}/api/public/v1/sales" \\\n+  -H "Authorization: Bearer YOUR_API_KEY" \\\n+  -H "Content-Type: application/json" \\\n+  -d '{"quantity": 2, "unit_price": 25, "total": 50}'`, "Sale example")}><Copy className="h-4 w-4" /></Button>
          </div>
          <div className="flex items-start gap-2 text-sm text-muted-foreground"><RotateCw className="mt-0.5 h-4 w-4 shrink-0" /><p>Successful creates return HTTP 201 with the new record. Invalid input returns HTTP 400; missing, invalid, or revoked keys return HTTP 401.</p></div>
          <Button variant="outline" size="sm" onClick={() => void loadKeys()} disabled={loading}><Check className="mr-2 h-4 w-4" />Refresh keys</Button>
        </CardContent>
      </Card>
    </div>
  );
}