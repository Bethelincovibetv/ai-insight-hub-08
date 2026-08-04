// Savings Goals — create goals, track progress, add contributions.
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Target, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useAccess } from "@/hooks/useAccess";
import { useCurrency } from "@/lib/currency";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";

export const Route = createFileRoute("/savings")({
  head: () => ({
    meta: [
      { title: "Savings Goals — Track Sales AI" },
      { name: "description", content: "Create savings goals, log contributions and watch your progress grow." },
      { property: "og:title", content: "Savings Goals — Track Sales AI" },
      { property: "og:description", content: "Set targets, save steadily and hit your money goals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <AppShell>
      <Savings />
    </AppShell>
  ),
});

interface Goal {
  id: string;
  name: string;
  target_amount: number;
  saved_amount: number;
  target_date: string | null;
  notes: string | null;
}

function Savings() {
  const { user } = useAuth();
  const { effectiveOwnerId } = useAccess();
  const ownerId = effectiveOwnerId ?? user?.id ?? "";
  const { format } = useCurrency();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!ownerId) return;
    setLoading(true);
    const { data } = await supabase
      .from("savings_goals")
      .select("id, name, target_amount, saved_amount, target_date, notes")
      .eq("user_id", ownerId)
      .order("created_at", { ascending: false });
    setGoals((data ?? []) as Goal[]);
    setLoading(false);
  }, [ownerId]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    const amount = Number(target);
    if (!name.trim()) return toast.error("Give your goal a name");
    if (!Number.isFinite(amount) || amount <= 0) return toast.error("Enter a target amount");
    const { error } = await supabase.from("savings_goals").insert({
      user_id: ownerId,
      name: name.trim(),
      target_amount: amount,
      target_date: date || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Goal created");
    setName("");
    setTarget("");
    setDate("");
    load();
  };

  const contribute = async (g: Goal) => {
    const raw = window.prompt(`Add to "${g.name}"`, "0");
    if (raw === null) return;
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount === 0) return toast.error("Enter a valid amount");
    const next = Math.max(0, Number(g.saved_amount) + amount);
    const { error } = await supabase.from("savings_goals").update({ saved_amount: next }).eq("id", g.id);
    if (error) return toast.error(error.message);
    toast.success("Savings updated");
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("savings_goals").delete().eq("id", id);
    if (error) return toast.error(error.message);
    setGoals((gs) => gs.filter((g) => g.id !== id));
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Target className="h-6 w-6" /> Savings Goals
        </h1>
        <p className="text-sm text-muted-foreground">Set a target, save little by little, and track how close you are.</p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">New goal</CardTitle>
          <CardDescription>e.g. Rent 2027, New laptop, Emergency fund.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-[1fr_160px_170px_auto]">
            <div>
              <Label className="text-xs">Goal name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Emergency fund" />
            </div>
            <div>
              <Label className="text-xs">Target</Label>
              <Input type="number" min={0} value={target} onChange={(e) => setTarget(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Target date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="flex items-end">
              <Button onClick={add} className="w-full">
                <Plus className="mr-1 h-4 w-4" /> Add
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : goals.length === 0 ? (
        <p className="text-sm text-muted-foreground">No goals yet — create your first one above.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {goals.map((g) => {
            const pct = Number(g.target_amount) > 0 ? Math.min(100, (Number(g.saved_amount) / Number(g.target_amount)) * 100) : 0;
            return (
              <Card key={g.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{g.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {format(Number(g.saved_amount))} of {format(Number(g.target_amount))}
                      {g.target_date ? ` • by ${g.target_date}` : ""}
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => remove(g.id)} aria-label={`Delete ${g.name}`}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <Progress value={pct} className="mt-3" />
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{pct.toFixed(0)}% complete</span>
                  <Button size="sm" variant="outline" onClick={() => contribute(g)}>
                    Add savings
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
