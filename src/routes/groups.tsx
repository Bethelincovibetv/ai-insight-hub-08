import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Trash2, Users, Megaphone } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export const Route = createFileRoute("/groups")({
  component: () => <AppShell><Groups /></AppShell>,
});

interface Group { id: string; name: string; description: string | null; color: string | null }
interface Customer { id: string; name: string; email: string | null; phone: string | null }
interface Membership { group_id: string; customer_id: string }

function Groups() {
  const { user } = useAuth();
  const _access = useAccess();
  const ownerId: string = _access.effectiveOwnerId ?? user?.id ?? "";
  const [groups, setGroups] = useState<Group[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkMsg, setBulkMsg] = useState("");

  const load = async () => {
    if (!user) return;
    const [{ data: gs }, { data: cs }, { data: ms }] = await Promise.all([
      supabase.from("customer_groups").select("*").eq("user_id", ownerId).order("created_at", { ascending: false }),
      supabase.from("customers").select("id,name,email,phone").eq("user_id", ownerId).order("name"),
      supabase.from("customer_group_members").select("group_id,customer_id"),
    ]);
    setGroups((gs ?? []) as Group[]);
    setCustomers((cs ?? []) as Customer[]);
    setMemberships((ms ?? []) as Membership[]);
    if (!activeId && gs && gs[0]) setActiveId(gs[0].id);
  };
  useEffect(() => { load(); }, [user]);

  const create = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") ?? "").trim();
    const description = String(fd.get("description") ?? "").trim();
    if (!name) return toast.error("Name required");
    const { data, error } = await supabase.from("customer_groups").insert({ user_id: ownerId, name, description: description || null }).select().single();
    if (error) return toast.error(error.message);
    toast.success("Group created");
    setNewOpen(false);
    setActiveId(data.id);
    load();
  };

  const removeGroup = async (id: string) => {
    if (!confirm("Delete this group?")) return;
    await supabase.from("customer_groups").delete().eq("id", id);
    if (activeId === id) setActiveId(null);
    load();
  };

  const toggle = async (customerId: string, isMember: boolean) => {
    if (!activeId) return;
    if (isMember) {
      await supabase.from("customer_group_members").delete().eq("group_id", activeId).eq("customer_id", customerId);
    } else {
      await supabase.from("customer_group_members").insert({ group_id: activeId, customer_id: customerId });
    }
    load();
  };

  const sendBulk = async () => {
    if (!user || !activeId || !bulkMsg.trim()) return;
    const ids = memberships.filter((m) => m.group_id === activeId).map((m) => m.customer_id);
    if (ids.length === 0) return toast.error("Group has no customers");
    // Append note to each customer's notes field as a simple "broadcast"
    const targets = customers.filter((c) => ids.includes(c.id));
    const ts = new Date().toLocaleString();
    const stamp = `\n\n[Broadcast ${ts}] ${bulkMsg.trim()}`;
    await Promise.all(targets.map((c) => supabase.from("customers").update({ notes: stamp }).eq("id", c.id)));
    toast.success(`Note added to ${targets.length} customer${targets.length === 1 ? "" : "s"}`);
    setBulkMsg("");
    setBulkOpen(false);
  };

  const inGroup = (cid: string) => memberships.some((m) => m.group_id === activeId && m.customer_id === cid);
  const groupCount = (gid: string) => memberships.filter((m) => m.group_id === gid).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Users className="h-6 w-6" /> Customer Groups</h1>
          <p className="text-sm text-muted-foreground">Organize customers into groups (e.g. VIP, Wholesale) and broadcast messages.</p>
        </div>
        <Dialog open={newOpen} onOpenChange={setNewOpen}>
          <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" /> New group</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New customer group</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-3">
              <div><Label htmlFor="name">Name</Label><Input id="name" name="name" required maxLength={50} /></div>
              <div><Label htmlFor="description">Description</Label><Input id="description" name="description" maxLength={200} /></div>
              <DialogFooter><Button type="submit">Create</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 md:grid-cols-[280px_1fr]">
        <Card className="p-2">
          {groups.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No groups yet.</p>
          ) : (
            <ul className="space-y-1">
              {groups.map((g) => (
                <li key={g.id} className="flex items-center gap-1">
                  <button onClick={() => setActiveId(g.id)} className={`flex-1 rounded-md p-2 text-left text-sm ${activeId === g.id ? "bg-accent" : "hover:bg-accent/50"}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-medium truncate">{g.name}</span>
                      <Badge variant="secondary" className="text-[10px]">{groupCount(g.id)}</Badge>
                    </div>
                    {g.description && <p className="text-xs text-muted-foreground truncate">{g.description}</p>}
                  </button>
                  <Button variant="ghost" size="icon" onClick={() => removeGroup(g.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-4">
          {!activeId ? (
            <p className="text-center text-sm text-muted-foreground">Select or create a group to manage members.</p>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold">Members</h3>
                <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
                  <DialogTrigger asChild><Button size="sm" variant="outline"><Megaphone className="mr-1 h-4 w-4" /> Broadcast note</Button></DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Broadcast note to group</DialogTitle></DialogHeader>
                    <Textarea value={bulkMsg} onChange={(e) => setBulkMsg(e.target.value)} placeholder="Message…" rows={4} />
                    <DialogFooter><Button onClick={sendBulk}>Send</Button></DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
              {customers.length === 0 ? (
                <p className="text-sm text-muted-foreground">No customers. Add some first from the Customers page.</p>
              ) : (
                <ul className="max-h-[480px] space-y-1 overflow-auto">
                  {customers.map((c) => {
                    const m = inGroup(c.id);
                    return (
                      <li key={c.id} className="flex items-center gap-3 rounded-md p-2 hover:bg-accent/40">
                        <Checkbox checked={m} onCheckedChange={() => toggle(c.id, m)} />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium truncate">{c.name}</div>
                          <div className="text-xs text-muted-foreground truncate">{c.email ?? c.phone ?? ""}</div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
