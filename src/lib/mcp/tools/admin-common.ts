import { createClient } from "@supabase/supabase-js";
import type { ToolContext } from "@lovable.dev/mcp-js";

/** Caller-scoped client: RLS applies as the signed-in user. */
export function sbForUser(ctx: ToolContext) {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const fail = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true });

/** Returns a client only when the caller holds the admin role (checked server-side). */
export async function requireAdmin(ctx: ToolContext) {
  if (!ctx.isAuthenticated()) return { error: fail("Not authenticated") };
  const sb = sbForUser(ctx);
  const { data, error } = await sb.rpc("has_role", { _user_id: ctx.getUserId()!, _role: "admin" });
  if (error || data !== true) return { error: fail("Admin access required") };
  return { sb };
}
