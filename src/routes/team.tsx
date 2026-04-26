import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export const Route = createFileRoute("/team")({
  component: () => (
    <AppShell>
      <Team />
    </AppShell>
  ),
});

interface Member {
  id: string;
  member_email: string;
  member_user_id: string | null;
  role: "manager" | "staff" | "viewer";
  active: boolean;
  joined_at: string | null;
  invited_at: string;
}

function Team() {
  const { user } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"manager" | "staff" | "viewer">("staff");

  const load = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("business_members")
      .select("*")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false });
    setMembers((data as Member[]) ?? []);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user]);

  const onInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !email.trim()) return;
    const { error } = await supabase.from("business_members").insert({
      owner_id: user.id,
      member_email: email.trim().toLowerCase(),
      role,
    });
    if (error) return toast.error(error.message);
    toast.success(`Invited ${email}. They'll get access once they sign up with this email.`);
    setEmail(""); setRole("staff"); setOpen(false);
    load();
  };

  const onToggle = async (m: Member, active: boolean) => {
    await supabase.from("business_members").update({ active }).eq("id", m.id);
    load();
  };

  const onChangeRole = async (m: Member, r: "manager" | "staff" | "viewer") => {
    await supabase.from("business_members").update({ role: r }).eq("id", m.id);
    load();
  };

  const onDelete = async (id: string) => {
    if (!confirm("Remove team member?")) return;
    await supabase.from("business_members").delete().eq("id", id);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Team</h1>
          <p className="text-sm text-muted-foreground">Workers can access your business data based on their role.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><UserPlus className="mr-1 h-4 w-4" /> Invite member</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Invite a team member</DialogTitle></DialogHeader>
            <form onSubmit={onInvite} className="space-y-4">
              <div>
                <Label>Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                <p className="mt-1 text-xs text-muted-foreground">
                  They'll get access automatically when they sign up with this email.
                </p>
              </div>
              <div>
                <Label>Role</Label>
                <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manager">Manager — full access</SelectItem>
                    <SelectItem value="staff">Staff — day-to-day operations</SelectItem>
                    <SelectItem value="viewer">Viewer — read only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" className="w-full"><Plus className="mr-1 h-4 w-4" /> Send invite</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Active</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No team members yet.</TableCell></TableRow>
            ) : (
              members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-medium">{m.member_email}</TableCell>
                  <TableCell>
                    <Select value={m.role} onValueChange={(v) => onChangeRole(m, v as typeof m.role)}>
                      <SelectTrigger className="h-8 w-[110px]"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="manager">Manager</SelectItem>
                        <SelectItem value="staff">Staff</SelectItem>
                        <SelectItem value="viewer">Viewer</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    {m.member_user_id ? (
                      <Badge variant="default">Joined</Badge>
                    ) : (
                      <Badge variant="outline">Pending</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">{m.joined_at ? new Date(m.joined_at).toLocaleDateString() : "—"}</TableCell>
                  <TableCell>
                    <Switch checked={m.active} onCheckedChange={(v) => onToggle(m, v)} />
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" onClick={() => onDelete(m.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
