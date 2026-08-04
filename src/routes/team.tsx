import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Trash2, UserPlus, Pencil, KeyRound } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { TeamActivity } from "@/components/TeamActivity";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/lib/currency";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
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
  full_name: string | null;
  salary: number | null;
  salary_currency: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_name: string | null;
  allowed_features: string[] | null;
}

const FEATURE_OPTIONS: { key: string; label: string }[] = [
  { key: "dashboard", label: "Dashboard" },
  { key: "customers", label: "Customers" },
  { key: "groups", label: "Customer Groups" },
  { key: "products", label: "Products" },
  { key: "sales", label: "Sales" },
  { key: "orders", label: "Orders" },
  { key: "storefront", label: "Storefront" },
  { key: "suppliers", label: "Suppliers" },
  { key: "expenses", label: "Expenses" },
  { key: "recurring", label: "Recurring Expenses" },
  { key: "budget", label: "Budget Planner" },
  { key: "savings", label: "Savings Goals" },
  { key: "bills", label: "Bill Reminders" },

  { key: "invoices", label: "Invoices" },
  { key: "appointments", label: "Appointments" },
  { key: "reports", label: "Reports" },
  { key: "insights", label: "AI Insights" },
  { key: "tax", label: "Tax Calculator" },
  { key: "team", label: "Team" },
  { key: "notifications", label: "Notifications" },
  { key: "feedback", label: "Feedback" },
  { key: "chat", label: "Customer Support" },
  { key: "community", label: "Community" },
  { key: "connect", label: "Connect" },
  { key: "messages", label: "Messages" },
  { key: "salary", label: "Salary Dashboard" },
  { key: "subscription", label: "Subscription" },
  { key: "help", label: "How-to Guide" },
  { key: "settings", label: "Settings" },
];


interface FormState {
  full_name: string;
  email: string;
  password: string;
  role: "manager" | "staff" | "viewer";
  salary: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
  allowed_features: string[];
}

const emptyForm: FormState = {
  full_name: "",
  email: "",
  password: "",
  role: "staff",
  salary: "",
  bank_name: "",
  bank_account_number: "",
  bank_account_name: "",
  allowed_features: ["dashboard", "sales", "products", "customers"],
};

function Team() {
  const { user } = useAuth();
  const { format, currency } = useCurrency();
  const { isEnabled } = usePlatformSettings();
  const featureOptions = FEATURE_OPTIONS.filter((f) => isEnabled(f.key));

  const [members, setMembers] = useState<Member[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  // edit dialog
  const [editing, setEditing] = useState<Member | null>(null);

  // password dialog
  const [pwMember, setPwMember] = useState<Member | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const load = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("business_members")
      .select("*")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false });
    setMembers((data as Member[]) ?? []);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (form.password.length < 8) return toast.error("Password must be at least 8 characters");
    setSubmitting(true);
    const { data, error } = await supabase.functions.invoke("manage-staff", {
      body: {
        action: "create",
        full_name: form.full_name,
        email: form.email.trim().toLowerCase(),
        password: form.password,
        role: form.role,
        salary: Number(form.salary) || 0,
        salary_currency: currency,
        bank_name: form.bank_name,
        bank_account_number: form.bank_account_number,
        bank_account_name: form.bank_account_name,
        allowed_features: form.allowed_features,
      },
    });
    setSubmitting(false);
    if (error || (data as { error?: string })?.error) {
      return toast.error(error?.message ?? (data as { error?: string }).error ?? "Failed");
    }
    toast.success(`${form.full_name} can now log in with their email and password.`);
    setForm(emptyForm);
    setCreateOpen(false);
    load();
  };

  const onSaveEdit = async () => {
    if (!editing) return;
    const { error } = await supabase
      .from("business_members")
      .update({
        full_name: editing.full_name,
        role: editing.role,
        salary: editing.salary ?? 0,
        bank_name: editing.bank_name,
        bank_account_number: editing.bank_account_number,
        bank_account_name: editing.bank_account_name,
        allowed_features: editing.allowed_features ?? [],
      })
      .eq("id", editing.id);
    if (error) return toast.error(error.message);
    toast.success("Staff updated");
    setEditing(null);
    load();
  };

  const onResetPassword = async () => {
    if (!pwMember || newPassword.length < 8)
      return toast.error("Password must be at least 8 characters");
    const { data, error } = await supabase.functions.invoke("manage-staff", {
      body: { action: "update_password", member_id: pwMember.id, password: newPassword },
    });
    if (error || (data as { error?: string })?.error)
      return toast.error(error?.message ?? (data as { error?: string }).error ?? "Failed");
    toast.success("Password updated");
    setPwMember(null);
    setNewPassword("");
  };

  const onToggle = async (m: Member, active: boolean) => {
    await supabase.from("business_members").update({ active }).eq("id", m.id);
    load();
  };

  const onDelete = async (id: string) => {
    if (!confirm("Remove this staff member? Their login will lose access to your business.")) return;
    await supabase.from("business_members").delete().eq("id", id);
    load();
  };

  const toggleFeature = (state: FormState, key: string): FormState => ({
    ...state,
    allowed_features: state.allowed_features.includes(key)
      ? state.allowed_features.filter((k) => k !== key)
      : [...state.allowed_features, key],
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Staff</h1>
          <p className="text-sm text-muted-foreground">
            Register your staff with login details, salary, and the exact features they can manage.
          </p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button>
              <UserPlus className="mr-1 h-4 w-4" /> Register staff
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Register a staff member</DialogTitle>
            </DialogHeader>
            <form onSubmit={onCreate} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Full name</Label>
                  <Input
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Role</Label>
                  <Select
                    value={form.role}
                    onValueChange={(v) => setForm({ ...form, role: v as FormState["role"] })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manager">Manager — full access</SelectItem>
                      <SelectItem value="staff">Staff — only assigned features</SelectItem>
                      <SelectItem value="viewer">Viewer — read only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Login email</Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label>Login password</Label>
                  <Input
                    type="text"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="At least 8 characters"
                    required
                  />
                </div>
              </div>

              <div>
                <Label>Features this staff can manage</Label>
                <p className="text-xs text-muted-foreground">
                  Tick the menus they should see when they log in. Managers always see everything.
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border p-3 sm:grid-cols-3">
                  {featureOptions.map((f) => (
                    <label
                      key={f.key}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={form.allowed_features.includes(f.key)}
                        onCheckedChange={() => setForm((s) => toggleFeature(s, f.key))}
                      />
                      {f.label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Monthly salary ({currency})</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.salary}
                    onChange={(e) => setForm({ ...form, salary: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Bank name</Label>
                  <Input
                    value={form.bank_name}
                    onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Account number</Label>
                  <Input
                    value={form.bank_account_number}
                    onChange={(e) =>
                      setForm({ ...form, bank_account_number: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Account holder name</Label>
                  <Input
                    value={form.bank_account_name}
                    onChange={(e) =>
                      setForm({ ...form, bank_account_name: e.target.value })
                    }
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                <Plus className="mr-1 h-4 w-4" />
                {submitting ? "Creating account…" : "Create staff account"}
              </Button>
              <p className="text-xs text-muted-foreground">
                The staff can log in immediately with the email and password above.
              </p>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Salary</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Active</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  No staff yet. Click “Register staff” to add your first.
                </TableCell>
              </TableRow>
            ) : (
              members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-medium">{m.full_name ?? "—"}</TableCell>
                  <TableCell className="text-xs">{m.member_email}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {m.role}
                    </Badge>
                  </TableCell>
                  <TableCell>{m.salary ? format(Number(m.salary)) : "—"}</TableCell>
                  <TableCell>
                    {m.member_user_id ? (
                      <Badge variant="default">Active login</Badge>
                    ) : (
                      <Badge variant="outline">Pending</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Switch checked={m.active} onCheckedChange={(v) => onToggle(m, v)} />
                  </TableCell>
                  <TableCell className="space-x-1 text-right">
                    <Button variant="ghost" size="icon" onClick={() => setEditing(m)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {m.member_user_id && (
                      <Button variant="ghost" size="icon" onClick={() => setPwMember(m)}>
                        <KeyRound className="h-4 w-4" />
                      </Button>
                    )}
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

      {user && (
        <TeamActivity
          ownerId={user.id}
          staff={[
            { id: user.id, name: "You" },
            ...members.map((m) => ({ id: m.member_user_id, name: m.full_name ?? m.member_email })),
          ]}
        />
      )}

      {/* Edit dialog */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit staff details</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Full name</Label>
                  <Input
                    value={editing.full_name ?? ""}
                    onChange={(e) =>
                      setEditing({ ...editing, full_name: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Role</Label>
                  <Select
                    value={editing.role}
                    onValueChange={(v) =>
                      setEditing({ ...editing, role: v as Member["role"] })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manager">Manager</SelectItem>
                      <SelectItem value="staff">Staff</SelectItem>
                      <SelectItem value="viewer">Viewer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Salary</Label>
                  <Input
                    type="number"
                    value={editing.salary ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, salary: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label>Bank name</Label>
                  <Input
                    value={editing.bank_name ?? ""}
                    onChange={(e) =>
                      setEditing({ ...editing, bank_name: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Account number</Label>
                  <Input
                    value={editing.bank_account_number ?? ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        bank_account_number: e.target.value,
                      })
                    }
                  />
                </div>
                <div>
                  <Label>Account holder name</Label>
                  <Input
                    value={editing.bank_account_name ?? ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        bank_account_name: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div>
                <Label>Features this staff can manage</Label>
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border p-3 sm:grid-cols-3">
                  {FEATURE_OPTIONS.map((f) => {
                    const allowed = editing.allowed_features ?? [];
                    const checked = allowed.includes(f.key);
                    return (
                      <label
                        key={f.key}
                        className="flex cursor-pointer items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => {
                            const next = checked
                              ? allowed.filter((k) => k !== f.key)
                              : [...allowed, f.key];
                            setEditing({ ...editing, allowed_features: next });
                          }}
                        />
                        {f.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              <Button onClick={onSaveEdit} className="w-full">
                Save changes
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Password reset dialog */}
      <Dialog open={!!pwMember} onOpenChange={(o) => !o && setPwMember(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set new password for {pwMember?.full_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
            />
            <Button onClick={onResetPassword} className="w-full">
              Update password
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
