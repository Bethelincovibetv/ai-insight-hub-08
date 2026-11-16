import { PasswordInput } from "@/components/PasswordInput";
// Save / recover flow for the three security questions.
// - SaveSecurityAnswers: authenticated user sets or updates their answers.
//   Old plaintext answers (owner-readable) are shown so users can review
//   before overwriting.
// - RecoverWithSecurityAnswers: public form used from the sign-in page.
// Which questions are shown is controlled by admin platform toggles:
//   security_q_mother, security_q_teacher, security_q_age.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";

export const SECURITY_QUESTIONS = {
  mother: "Your mother's English name",
  teacher: "The name of your primary school teacher",
  age: "Your current age (number)",
};

async function sha256(s: string) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(s.trim().toLowerCase().replace(/\s+/g, " ")),
  );
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function useEnabledQuestions() {
  const { isEnabled } = usePlatformSettings();
  return {
    mother: isEnabled("security_q_mother"),
    teacher: isEnabled("security_q_teacher"),
    age: isEnabled("security_q_age"),
    any: isEnabled("security_q_mother") || isEnabled("security_q_teacher") || isEnabled("security_q_age"),
  };
}

export function SaveSecurityAnswers({ onSaved }: { onSaved?: () => void }) {
  const enabled = useEnabledQuestions();
  const [mother, setMother] = useState("");
  const [teacher, setTeacher] = useState("");
  const [age, setAge] = useState("");
  const [oldMother, setOldMother] = useState("");
  const [oldTeacher, setOldTeacher] = useState("");
  const [oldAge, setOldAge] = useState("");
  const [busy, setBusy] = useState(false);
  const [hasExisting, setHasExisting] = useState<boolean | null>(null);
  const [editing, setEditing] = useState(false);
  const [showOld, setShowOld] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data } = await supabase
        .from("security_answers")
        .select("user_id, mother_name_plain, teacher_name_plain, age_plain")
        .eq("user_id", u.user.id)
        .maybeSingle();
      setHasExisting(!!data);
      if (data) {
        const d = data as { mother_name_plain?: string; teacher_name_plain?: string; age_plain?: string };
        setOldMother(d.mother_name_plain ?? "");
        setOldTeacher(d.teacher_name_plain ?? "");
        setOldAge(d.age_plain ?? "");
        setMother(d.mother_name_plain ?? "");
        setTeacher(d.teacher_name_plain ?? "");
        setAge(d.age_plain ?? "");
      }
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing = [
      enabled.mother && !mother.trim(),
      enabled.teacher && !teacher.trim(),
      enabled.age && !age.trim(),
    ].some(Boolean);
    if (missing) return toast.error("Please answer all required questions");

    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setBusy(false); return toast.error("Not signed in"); }

    const [m, t, a] = await Promise.all([
      enabled.mother ? sha256(mother) : Promise.resolve(""),
      enabled.teacher ? sha256(teacher) : Promise.resolve(""),
      enabled.age ? sha256(age) : Promise.resolve(""),
    ]);
    const { error } = await supabase.from("security_answers").upsert({
      user_id: u.user.id,
      mother_name_hash: m,
      teacher_name_hash: t,
      age_hash: a,
      mother_name_plain: enabled.mother ? mother.trim() : null,
      teacher_name_plain: enabled.teacher ? teacher.trim() : null,
      age_plain: enabled.age ? age.trim() : null,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(hasExisting ? "Security answers updated" : "Security answers saved");
    setHasExisting(true);
    setEditing(false);
    setOldMother(mother.trim()); setOldTeacher(teacher.trim()); setOldAge(age.trim());
    onSaved?.();
  };

  if (!enabled.any) {
    return <p className="text-sm text-muted-foreground">Security questions are currently disabled by the admin.</p>;
  }

  const mask = (s: string) => (s ? "•".repeat(Math.min(10, Math.max(3, s.length))) : "—");

  if (hasExisting && !editing) {
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-2 rounded-lg border bg-emerald-50 dark:bg-emerald-950/30 p-3 text-sm">
          <CheckCircle2 className="h-4 w-4 mt-0.5 text-emerald-600 shrink-0" />
          <div>
            <p className="font-medium text-emerald-900 dark:text-emerald-100">Your security questions are set</p>
            <p className="text-xs text-emerald-800/80 dark:text-emerald-200/80">
              Use them on the sign-in page to reset your password without email.
            </p>
          </div>
        </div>
        <div className="rounded-lg border bg-muted/40 p-3 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-medium text-muted-foreground">Your current answers</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowOld((v) => !v)}>
              {showOld ? <><EyeOff className="mr-1 h-3.5 w-3.5" /> Hide</> : <><Eye className="mr-1 h-3.5 w-3.5" /> Show</>}
            </Button>
          </div>
          <div className="grid gap-1">
            {enabled.mother && <div>Mother: <span className="font-mono">{showOld ? (oldMother || "—") : mask(oldMother)}</span></div>}
            {enabled.teacher && <div>Teacher: <span className="font-mono">{showOld ? (oldTeacher || "—") : mask(oldTeacher)}</span></div>}
            {enabled.age && <div>Age: <span className="font-mono">{showOld ? (oldAge || "—") : mask(oldAge)}</span></div>}
          </div>
          {!oldMother && !oldTeacher && !oldAge && (
            <p className="text-muted-foreground italic">Your saved answers can't be displayed (older record). Click Update answers to set them again.</p>
          )}
        </div>
        <Button variant="outline" onClick={() => setEditing(true)}>Update answers</Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {hasExisting && (
        <div className="rounded-lg border bg-muted/40 p-3 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-medium text-muted-foreground">Your current answers</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowOld((v) => !v)}>
              {showOld ? <><EyeOff className="mr-1 h-3.5 w-3.5" /> Hide</> : <><Eye className="mr-1 h-3.5 w-3.5" /> Show</>}
            </Button>
          </div>
          <div className="grid gap-1">
            {enabled.mother && <div>Mother: <span className="font-mono">{showOld ? (oldMother || "—") : mask(oldMother)}</span></div>}
            {enabled.teacher && <div>Teacher: <span className="font-mono">{showOld ? (oldTeacher || "—") : mask(oldTeacher)}</span></div>}
            {enabled.age && <div>Age: <span className="font-mono">{showOld ? (oldAge || "—") : mask(oldAge)}</span></div>}
          </div>
        </div>
      )}
      <ol className="text-xs text-muted-foreground space-y-1 list-decimal pl-4">
        <li>Answer only with things you'll always remember.</li>
        <li>These are used to reset your password without email.</li>
      </ol>
      {enabled.mother && (
        <div className="space-y-1.5">
          <Label>{SECURITY_QUESTIONS.mother}</Label>
          <Input value={mother} onChange={(e) => setMother(e.target.value)} placeholder="e.g. Mary" autoComplete="off" />
        </div>
      )}
      {enabled.teacher && (
        <div className="space-y-1.5">
          <Label>{SECURITY_QUESTIONS.teacher}</Label>
          <Input value={teacher} onChange={(e) => setTeacher(e.target.value)} placeholder="e.g. Mrs. Adamu" autoComplete="off" />
        </div>
      )}
      {enabled.age && (
        <div className="space-y-1.5">
          <Label>{SECURITY_QUESTIONS.age}</Label>
          <Input value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" placeholder="e.g. 32" autoComplete="off" />
        </div>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving..." : hasExisting ? "Update answers" : "Save answers"}
        </Button>
        {hasExisting && (
          <Button type="button" variant="ghost" onClick={() => { setEditing(false); setMother(oldMother); setTeacher(oldTeacher); setAge(oldAge); }}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

export function RecoverWithSecurityAnswers({ onDone }: { onDone?: () => void }) {
  const enabled = useEnabledQuestions();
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
        mother_name: enabled.mother ? mother : undefined,
        teacher_name: enabled.teacher ? teacher : undefined,
        age: enabled.age ? age : undefined,
        new_password: pwd,
      },
    });
    setBusy(false);
    const err = error?.message || (data as { error?: string })?.error;
    if (err) return toast.error(err);
    toast.success("Password updated — you can sign in now");
    onDone?.();
  };

  if (!enabled.any) {
    return <p className="text-sm text-muted-foreground">Password recovery via security questions is disabled. Contact support.</p>;
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1.5">
        <Label>Email</Label>
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      {enabled.mother && (
        <div className="space-y-1.5">
          <Label>{SECURITY_QUESTIONS.mother}</Label>
          <Input value={mother} onChange={(e) => setMother(e.target.value)} required autoComplete="off" />
        </div>
      )}
      {enabled.teacher && (
        <div className="space-y-1.5">
          <Label>{SECURITY_QUESTIONS.teacher}</Label>
          <Input value={teacher} onChange={(e) => setTeacher(e.target.value)} required autoComplete="off" />
        </div>
      )}
      {enabled.age && (
        <div className="space-y-1.5">
          <Label>{SECURITY_QUESTIONS.age}</Label>
          <Input value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" required autoComplete="off" />
        </div>
      )}
      <div className="space-y-1.5">
        <Label>New password</Label>
        <PasswordInput  value={pwd} onChange={(e) => setPwd(e.target.value)} minLength={6} required />
      </div>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? "Verifying..." : "Set new password"}
      </Button>
    </form>
  );
}
