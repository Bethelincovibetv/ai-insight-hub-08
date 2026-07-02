// Blocking modal shown once per session until the signed-in user has
// set their security questions. Skipped when the admin has disabled all
// three security question toggles.
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { SaveSecurityAnswers } from "@/components/SecurityAnswers";

export function RecoverySetupPrompt() {
  const { user } = useAuth();
  const { isEnabled, loading } = usePlatformSettings();
  const [open, setOpen] = useState(false);
  const anyEnabled = isEnabled("security_q_mother") || isEnabled("security_q_teacher") || isEnabled("security_q_age");

  useEffect(() => {
    if (!user || loading || !anyEnabled) return;
    (async () => {
      const { data } = await supabase
        .from("security_answers")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (!data) setOpen(true);
    })();
  }, [user, loading, anyEnabled]);

  if (!user || !anyEnabled) return null;

  return (
    <Dialog open={open} onOpenChange={() => { /* blocking until saved */ }}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Finish setting up your account
          </DialogTitle>
          <DialogDescription>
            Please answer your security questions now. You'll use them to reset your password if you ever forget it — no email needed.
          </DialogDescription>
        </DialogHeader>
        <SaveSecurityAnswers onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
