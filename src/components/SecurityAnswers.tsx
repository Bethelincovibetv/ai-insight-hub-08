// Small helper component reused in Auth and Settings to set/reset password
// using three security questions. Public flow (no auth): pass mode="recover" with email.
// Authenticated flow (settings): pass mode="save" for the user to store their answers.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const SECURITY_QUESTIONS = {
  mother: "Your mother's English name",
  teacher: "The name of your primary school teacher",
  age: "Your current age (number)",
};

export function SaveSecurityAnswers() {
  const [mother, setMother] = useState("");
  const [teacher, setTeacher] = useState("");
  const [age, setAge] = useState("");
  const [busy, setBusy] = useState(false);
  const [hasExisting, setHasExisting] = useState<boolean | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data } = await supabase
        .from("security_answers")
        .select("user_id")
        .eq("user_id", u.user.id)
        .maybeSingle();
      setHasExisting(!!data);
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mother.trim() || !teacher.trim() || !age.trim()) {
      toast.error("Please answer all three questions");
      return;
    }
    setBusy(true);
    const enc = new TextEncoder();
    const hash = async (s: string) => {
      const buf = await crypto.subtle.digest("SHA-256", enc.encode(s.trim().toLowerCase().replace(/\s+/g, " ")));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    };
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setBusy(false); return toast.error("Not signed in"); }
    const [m, t, a] = await Promise.all([hash(mother), hash(teacher), hash(age)]);
    const { error } = await supabase.from("security_answers").upsert({
      user_id: u.user.id,
      mother_name_hash: m,
      teacher_name_hash: t,
      age_hash: a,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(hasExisting ? "Security answers updated" : "Security answers saved");
    setMother(""); setTeacher(""); setAge("");
    setHasExisting(true);
    setEditing(false);
  };

  // Already set, not editing — show status + "Update" button
  if (hasExisting && !editing) {
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-2 rounded-lg border bg-emerald-50 dark:bg-emerald-950/30 p-3 text-sm">
          <CheckCircle2 className="h-4 w-4 mt-0.5 text-emerald-600 shrink-0" />
          <div>
            <p className="font-medium text-emerald-900 dark:text-emerald-100">Your security questions are set</p>
            <p className="text-xs text-emerald-800/80 dark:text-emerald-200/80">
              You can use them to reset your password without email.
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={() => setEditing(true)}>Update answers</Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <ol className="text-xs text-muted-foreground space-y-1 list-decimal pl-4">
        <li>Answer the three questions below with things only you know.</li>
        <li>We store a one-way hash — nobody, including us, can read them back.</li>
        <li>Use these answers on the sign-in page's "Forgot password" to set a new password.</li>
      </ol>
      <div className="space-y-1.5">
        <Label>{SECURITY_QUESTIONS.mother}</Label>
        <Input value={mother} onChange={(e) => setMother(e.target.value)} placeholder="e.g. Mary" autoComplete="off" />
      </div>
      <div className="space-y-1.5">
        <Label>{SECURITY_QUESTIONS.teacher}</Label>
        <Input value={teacher} onChange={(e) => setTeacher(e.target.value)} placeholder="e.g. Mrs. Adamu" autoComplete="off" />
      </div>
      <div className="space-y-1.5">
        <Label>{SECURITY_QUESTIONS.age}</Label>
        <Input value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" placeholder="e.g. 32" autoComplete="off" />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving..." : hasExisting ? "Update answers" : "Save answers"}
        </Button>
        {hasExisting && (
          <Button type="button" variant="ghost" onClick={() => { setEditing(false); setMother(""); setTeacher(""); setAge(""); }}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

export function RecoverWithSecurityAnswers({ onDone }: { onDone?: () => void }) {
  const [email, setEmail] = useState("");
  const [mother, setMother] = useState("");
  const [teacher, setTeacher] = useState("");
  const [age, setAge] = useState("");
  const [pwd, setPwd] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.length < 6) return toast.error("Password must be at least 6 characters");
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("security-reset", {
      body: {
        action: "verify_and_reset",
        email: email.trim(),
        mother_name: mother,
        teacher_name: teacher,
        age,
        new_password: pwd,
      },
    });
    setBusy(false);
    const err = error?.message || (data as { error?: string })?.error;
    if (err) return toast.error(err);
    toast.success("Password updated — you can sign in now");
    onDone?.();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1.5">
        <Label>Email</Label>
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div className="space-y-1.5">
        <Label>{SECURITY_QUESTIONS.mother}</Label>
        <Input value={mother} onChange={(e) => setMother(e.target.value)} required />
      </div>
      <div className="space-y-1.5">
        <Label>{SECURITY_QUESTIONS.teacher}</Label>
        <Input value={teacher} onChange={(e) => setTeacher(e.target.value)} required />
      </div>
      <div className="space-y-1.5">
        <Label>{SECURITY_QUESTIONS.age}</Label>
        <Input value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" required />
      </div>
      <div className="space-y-1.5">
        <Label>New password</Label>
        <Input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} minLength={6} required />
      </div>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? "Verifying..." : "Set new password"}
      </Button>
    </form>
  );
}
