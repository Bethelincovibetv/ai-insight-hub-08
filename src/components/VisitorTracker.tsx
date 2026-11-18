import { useEffect, useRef } from "react";
import { useLocation } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const VISITOR_KEY = "tsa_visitor_id";
const SESSION_KEY = "tsa_visitor_session";
const LAST_HIT_KEY = "tsa_visitor_last_hit";
const SESSION_IDLE_MINUTES = 30;
const PATH_DEDUPE_SECONDS = 20;

/** Stable per-browser id (lifetime) used for unique-visitor counts. */
function getVisitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    // Keep the insert policy's session-id validation satisfied when browser storage is blocked.
    return crypto.randomUUID();
  }
}

/** Session id that rolls over after 30 minutes of inactivity. */
function getSessionId(): string {
  try {
    const now = Date.now();
    const lastHit = Number(localStorage.getItem(LAST_HIT_KEY) ?? 0);
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id || now - lastHit > SESSION_IDLE_MINUTES * 60_000) {
      id = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, id);
    }
    localStorage.setItem(LAST_HIT_KEY, String(now));
    return id;
  } catch {
    return getVisitorId();
  }
}

function detectDevice(ua: string): string {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|windows phone/i.test(ua)) return "mobile";
  return "desktop";
}

/**
 * Records one `site_visits` row per page view, de-duplicated only against
 * rapid double-fires (React strict mode / re-renders) so repeat visits and
 * return sessions are counted accurately.
 */
export function VisitorTracker() {
  const location = useLocation();
  const { user, loading } = useAuth();
  const lastSent = useRef<{ path: string; at: number } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (loading) return;

    const path = location.pathname;
    const now = Date.now();

    // Guard against duplicate fires for the same path within a few seconds.
    if (lastSent.current && lastSent.current.path === path && now - lastSent.current.at < PATH_DEDUPE_SECONDS * 1000) {
      return;
    }
    lastSent.current = { path, at: now };

    const sessionId = getSessionId();
    const ua = navigator.userAgent || "";
    const referrer = document.referrer && !document.referrer.includes(window.location.host) ? document.referrer : null;

    void (async () => {
      const { error } = await supabase.from("site_visits").insert({
        session_id: sessionId,
        user_id: user?.id ?? null,
        path,
        referrer,
        user_agent: ua,
        device: detectDevice(ua),
      });
      if (error) console.warn("visit tracking failed", error.message);
    })();
  }, [location.pathname, location.search, user?.id, loading]);

  return null;
}
