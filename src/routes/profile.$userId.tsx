import { createFileRoute, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/lib/currency";
import { Mail, Phone, MapPin, Briefcase, DollarSign, Users, Package, Receipt } from "lucide-react";

export const Route = createFileRoute("/profile/$userId")({
  component: () => (
    <AppShell>
      <UserProfile />
    </AppShell>
  ),
});

interface Profile {
  id: string;
  full_name: string | null;
  business_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  address: string | null;
  bio: string | null;
  job_title: string | null;
  gender: string | null;
  currency: string;
  created_at: string;
}

function UserProfile() {
  const { userId } = useParams({ from: "/profile/$userId" });
  const { format } = useCurrency();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState({ revenue: 0, customers: 0, products: 0, expenses: 0 });
  const [role, setRole] = useState<string>("member");

  useEffect(() => {
    (async () => {
      const [{ data: p }, { data: r }, { data: sales }, { data: cust }, { data: prod }, { data: exp }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
        supabase.from("sales").select("total").eq("user_id", userId),
        supabase.from("customers").select("id", { count: "exact", head: true }).eq("user_id", userId),
        supabase.from("products").select("id", { count: "exact", head: true }).eq("user_id", userId),
        supabase.from("expenses").select("amount").eq("user_id", userId),
      ]);
      setProfile(p as Profile);
      setRole(r?.role ?? "member");
      setStats({
        revenue: (sales ?? []).reduce((s, x) => s + Number(x.total || 0), 0),
        customers: cust?.length ?? 0,
        products: prod?.length ?? 0,
        expenses: (exp ?? []).reduce((s, x) => s + Number(x.amount || 0), 0),
      });
    })();
  }, [userId]);

  if (!profile) return <p className="text-muted-foreground">Loading...</p>;

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar className="h-24 w-24">
            <AvatarImage src={profile.avatar_url ?? undefined} />
            <AvatarFallback className="text-xl">{profile.full_name?.[0]?.toUpperCase() ?? "U"}</AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold">{profile.full_name ?? "Unnamed"}</h1>
              <Badge variant={role === "admin" ? "default" : "secondary"}>{role}</Badge>
            </div>
            {profile.business_name && <p className="text-muted-foreground">{profile.business_name}</p>}
            {profile.job_title && <p className="text-sm text-muted-foreground">{profile.job_title}</p>}
            <p className="mt-2 text-xs text-muted-foreground">
              Joined {new Date(profile.created_at).toLocaleDateString()}
            </p>
          </div>
        </div>

        {profile.bio && <p className="mt-4 text-sm">{profile.bio}</p>}

        <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          {profile.phone && <div className="flex items-center gap-2"><Phone className="h-4 w-4 text-muted-foreground" />{profile.phone}</div>}
          {profile.address && <div className="flex items-center gap-2"><MapPin className="h-4 w-4 text-muted-foreground" />{profile.address}</div>}
          {profile.gender && <div className="flex items-center gap-2"><Briefcase className="h-4 w-4 text-muted-foreground" />{profile.gender}</div>}
          <div className="flex items-center gap-2"><DollarSign className="h-4 w-4 text-muted-foreground" />Currency: {profile.currency}</div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={DollarSign} label="Revenue" value={format(stats.revenue)} />
        <StatCard icon={Users} label="Customers" value={String(stats.customers)} />
        <StatCard icon={Package} label="Products" value={String(stats.products)} />
        <StatCard icon={Receipt} label="Expenses" value={format(stats.expenses)} />
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-1 text-xl font-bold">{value}</p>
        </div>
        <Icon className="h-6 w-6 text-muted-foreground" />
      </div>
    </Card>
  );
}
