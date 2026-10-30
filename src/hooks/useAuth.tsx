import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    let authEventReceived = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
      authEventReceived = true;
      if (!mounted) return;
      setSession(newSession);
      setUser(newSession?.user ?? null);
      setLoading(false);
    });

    void supabase.auth.getSession().then(({ data: { session: existing }, error }) => {
      if (!mounted) return;
      // An auth event can arrive while getSession is pending. Do not let an
      // older storage read overwrite a newer sign-in or sign-out event.
      if (!authEventReceived) {
        const resolvedSession = error ? null : existing;
        setSession(resolvedSession);
        setUser(resolvedSession?.user ?? null);
      }
      setLoading(false);
    }).catch(() => {
      if (!mounted) return;
      if (!authEventReceived) {
        setSession(null);
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    // Force a hard navigation so any auth-gated route unmounts cleanly and
    // the user lands on the public landing page instead of a blank screen.
    if (typeof window !== "undefined") {
      window.location.href = "/";
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
