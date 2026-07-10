import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Globe2, MessageCircle, Search } from "lucide-react";

export const Route = createFileRoute("/connect")({
  component: () => (
    <AppShell>
      <Connect />
    </AppShell>
  ),
});

interface UserRow {
  id: string;
  business_name: string | null;
  full_name: string | null;
  avatar_url: string | null;
  industry: string | null;
  bio: string | null;
}

const INDUSTRIES = ["retail", "restaurant", "salon", "services", "salary_earner", "other"];

function Connect() {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [industry, setIndustry] = useState<string>("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id,business_name,full_name,avatar_url,industry,bio")
        .limit(500);
      setUsers((data ?? []) as UserRow[]);
      setLoading(false);
    })();
  }, []);

  const filtered = useMemo(() => {
    return users.filter((u) => {
      if (u.id === user?.id) return false;
      if (industry !== "all" && (u.industry ?? "") !== industry) return false;
      if (q) {
        const hay = `${u.business_name ?? ""} ${u.full_name ?? ""} ${u.bio ?? ""}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [users, industry, q, user?.id]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Globe2 className="h-6 w-6" /> Connect
        </h1>
        <p className="text-sm text-muted-foreground">Find and message other business owners in your industry.</p>
      </div>

      <Card className="flex flex-col gap-2 p-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or business…" className="pl-8" />
        </div>
        <Select value={industry} onValueChange={setIndustry}>
          <SelectTrigger className="sm:w-48"><SelectValue placeholder="Industry" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All industries</SelectItem>
            {INDUSTRIES.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
          </SelectContent>
        </Select>
      </Card>

      {loading ? (
        <div className="flex justify-center p-8">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((u) => {
            const name = u.business_name ?? u.full_name ?? "Member";
            return (
              <Card key={u.id} className="flex items-center gap-3 p-3">
                {u.avatar_url ? (
                  <img src={u.avatar_url} alt={name} className="h-12 w-12 shrink-0 rounded-full object-cover" />
                ) : (
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{name}</div>
                  {u.industry && <Badge variant="secondary" className="mt-0.5 text-[10px]">{u.industry}</Badge>}
                  {u.bio && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{u.bio}</p>}
                </div>
                <Button asChild size="sm" className="gap-1">
                  <Link to="/messages/$userId" params={{ userId: u.id }}>
                    <MessageCircle className="h-4 w-4" /> Chat
                  </Link>
                </Button>
              </Card>
            );
          })}
          {filtered.length === 0 && (
            <p className="col-span-full rounded border bg-card p-6 text-center text-sm text-muted-foreground">
              No users match your filter.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
