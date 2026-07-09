import { useEffect } from "react";
import { useLocation } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const SESSION_KEY = "tsa_visitor_session";
const DEDUPE_KEY = "tsa_visitor_last";
const DEDUPE_MINUTES = 30;

function getSessionId(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return "no-storage";
  }
}

function detectDevice(ua: string): string {
  if (/mobile/i.test(ua)) return "mobile";
  if (/tablet|ipad/i.test(ua)) return "tablet";
  return "desktop";
}

/**
 * Fires a single `site_visits` row per (session, path) every 30 minutes.
 * Anonymous or authenticated — RLS allows insert for all; only admins can read.
 */
export function VisitorTracker() {
  const location = useLocation();
  const { user } = useAuth();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const path = location.pathname;
    // dedupe by session+path within window
    let last: Record<string, number> = {};
    try {
      last = JSON.parse(localStorage.getItem(DEDUPE_KEY) || "{}");
    } catch { /* noop */ }
    const now = Date.now();
    const prev = last[path] ?? 0;
    if (now - prev < DEDUPE_MINUTES * 60_000) return;

    const sessionId = getSessionId();
    const ua = navigator.userAgent || "";
    void supabase.from("site_visits").insert({
      session_id: sessionId,
      user_id: user?.id ?? null,
      path,
      referrer: document.referrer || null,
      user_agent: ua,
      device: detectDevice(ua),
    });

    last[path] = now;
    try { localStorage.setItem(DEDUPE_KEY, JSON.stringify(last)); } catch { /* noop */ }
  }, [location.pathname, user?.id]);

  return null;
}
