import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Pencil, Calendar as CalendarIcon, Clock, MapPin, User as UserIcon, Phone } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAccess } from "@/hooks/useAccess";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

export const Route = createFileRoute("/appointments")({
  head: () => ({
    meta: [
      { title: "Appointments — Track Sales AI" },
      { name: "description", content: "Book and manage business or personal appointments." },
    ],
  }),
  component: () => (
    <AppShell>
      <Appointments />
    </AppShell>
  ),
});

interface Appointment {
  id: string;
  title: string;
  description: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  location: string | null;
  scheduled_at: string;
  duration_minutes: number;
  kind: string;
  status: string;
}

const schema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  customer_name: z.string().trim().max(120).optional().or(z.literal("")),
  customer_phone: z.string().trim().max(40).optional().or(z.literal("")),
  customer_email: z.string().trim().email().max(160).optional().or(z.literal("")),
  location: z.string().trim().max(200).optional().or(z.literal("")),
  scheduled_at: z.string().min(1, "Date & time required"),
  duration_minutes: z.coerce.number().min(5).max(1440),
  kind: z.enum(["business", "personal"]),
  status: z.enum(["scheduled", "completed", "cancelled", "no_show"]),
});

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  scheduled: "default",
  completed: "secondary",
  cancelled: "destructive",
  no_show: "outline",
};

function Appointments() {
  const { effectiveOwnerId } = useAccess();
  const ownerId = effectiveOwnerId ?? "";
  const [items, setItems] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);

  type FormState = {
    title: string;
    description: string;
    customer_name: string;
    customer_phone: string;
    customer_email: string;
    location: string;
    scheduled_at: string;
    duration_minutes: number;
    kind: "business" | "personal";
    status: "scheduled" | "completed" | "cancelled" | "no_show";
  };
  const empty = useMemo<FormState>(
    () => ({
      title: "",
      description: "",
      customer_name: "",
      customer_phone: "",
      customer_email: "",
      location: "",
      scheduled_at: format(new Date(Date.now() + 60 * 60 * 1000), "yyyy-MM-dd'T'HH:mm"),
      duration_minutes: 30,
      kind: "business",
      status: "scheduled",
    }),
    [],
  );
  const [form, setForm] = useState<FormState>(empty);

  const load = async () => {
    if (!ownerId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("appointments")
      .select("*")
      .eq("owner_id", ownerId)
      .order("scheduled_at", { ascending: true });
    if (error) toast.error(error.message);
    setItems((data ?? []) as Appointment[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    if (!ownerId) return;
    const ch = supabase
      .channel(`appointments-${ownerId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "appointments", filter: `owner_id=eq.${ownerId}` },
        () => load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId]);

  const onOpen = (a?: Appointment) => {
    if (a) {
      setEditing(a);
      setForm({
        title: a.title,
        description: a.description ?? "",
        customer_name: a.customer_name ?? "",
        customer_phone: a.customer_phone ?? "",
        customer_email: a.customer_email ?? "",
        location: a.location ?? "",
        scheduled_at: format(new Date(a.scheduled_at), "yyyy-MM-dd'T'HH:mm"),
        duration_minutes: a.duration_minutes,
        kind: (a.kind as "business" | "personal") ?? "business",
        status: (a.status as "scheduled" | "completed" | "cancelled" | "no_show") ?? "scheduled",
      });
    } else {
      setEditing(null);
      setForm(empty);
    }
    setOpen(true);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id;
    if (!uid || !ownerId) return toast.error("Not signed in");

    const payload = {
      owner_id: ownerId,
      created_by: uid,
      title: parsed.data.title,
      description: parsed.data.description || null,
      customer_name: parsed.data.customer_name || null,
      customer_phone: parsed.data.customer_phone || null,
      customer_email: parsed.data.customer_email || null,
      location: parsed.data.location || null,
      scheduled_at: new Date(parsed.data.scheduled_at).toISOString(),
      duration_minutes: parsed.data.duration_minutes,
      kind: parsed.data.kind,
      status: parsed.data.status,
    };

    const { error } = editing
      ? await supabase.from("appointments").update(payload).eq("id", editing.id)
      : await supabase.from("appointments").insert(payload);
    if (error) return toast.error(error.message);
    toast.success(editing ? "Appointment updated" : "Appointment booked");
    setOpen(false);
    load();
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete this appointment?")) return;
    const { error } = await supabase.from("appointments").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    load();
  };

  const now = Date.now();
  const upcoming = items.filter((a) => new Date(a.scheduled_at).getTime() >= now && a.status === "scheduled");
  const past = items.filter((a) => new Date(a.scheduled_at).getTime() < now || a.status !== "scheduled");

  const renderCard = (a: Appointment) => (
    <Card key={a.id} className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{a.title}</h3>
            <Badge variant={a.kind === "personal" ? "outline" : "secondary"}>{a.kind}</Badge>
            <Badge variant={STATUS_VARIANT[a.status] ?? "outline"}>{a.status.replace("_", " ")}</Badge>
          </div>
          <div className="mt-2 grid gap-1 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-3.5 w-3.5" />
              {format(new Date(a.scheduled_at), "EEE, MMM d, yyyy 'at' h:mm a")}
              <span className="ml-1 inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {a.duration_minutes}m
              </span>
            </div>
            {a.customer_name && (
              <div className="flex items-center gap-2">
                <UserIcon className="h-3.5 w-3.5" /> {a.customer_name}
              </div>
            )}
            {a.customer_phone && (
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5" /> {a.customer_phone}
              </div>
            )}
            {a.location && (
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5" /> {a.location}
              </div>
            )}
            {a.description && <p className="mt-1 line-clamp-2">{a.description}</p>}
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button variant="ghost" size="icon" onClick={() => onOpen(a)} aria-label="Edit">
            <Pencil className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => onDelete(a.id)} aria-label="Delete">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <CalendarIcon className="h-6 w-6" /> Appointments
          </h1>
          <p className="text-sm text-muted-foreground">
            Book business or personal appointments. Owners and team members see them in real time.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => onOpen()}>
              <Plus className="mr-1 h-4 w-4" /> Book appointment
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit appointment" : "Book a new appointment"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={onSubmit} className="space-y-3">
              <div>
                <Label>Title</Label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Type</Label>
                  <Select value={form.kind} onValueChange={(v: "business" | "personal") => setForm({ ...form, kind: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="business">Business</SelectItem>
                      <SelectItem value="personal">Personal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={(v: "scheduled" | "completed" | "cancelled" | "no_show") => setForm({ ...form, status: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="scheduled">Scheduled</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                      <SelectItem value="no_show">No-show</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Date & time</Label>
                  <Input
                    type="datetime-local"
                    value={form.scheduled_at}
                    onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Duration (minutes)</Label>
                  <Input
                    type="number"
                    min={5}
                    max={1440}
                    value={form.duration_minutes}
                    onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })}
                    required
                  />
                </div>
              </div>
              <div>
                <Label>Customer / contact name</Label>
                <Input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Phone</Label>
                  <Input value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} />
                </div>
                <div>
                  <Label>Email</Label>
                  <Input type="email" value={form.customer_email} onChange={(e) => setForm({ ...form, customer_email: e.target.value })} />
                </div>
              </div>
              <div>
                <Label>Location</Label>
                <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Address, link, or 'Phone call'" />
              </div>
              <div>
                <Label>Notes</Label>
                <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit">{editing ? "Save changes" : "Book"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Tabs defaultValue="upcoming">
        <TabsList>
          <TabsTrigger value="upcoming">Upcoming ({upcoming.length})</TabsTrigger>
          <TabsTrigger value="past">Past / closed ({past.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="upcoming" className="space-y-3 pt-3">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : upcoming.length === 0 ? (
            <Card className="p-8 text-center text-muted-foreground">
              No upcoming appointments. Click <strong>Book appointment</strong> to add one.
            </Card>
          ) : (
            upcoming.map(renderCard)
          )}
        </TabsContent>
        <TabsContent value="past" className="space-y-3 pt-3">
          {past.length === 0 ? (
            <Card className="p-8 text-center text-muted-foreground">No past appointments yet.</Card>
          ) : (
            past.map(renderCard)
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
