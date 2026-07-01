// Password recovery via security questions + admin password reset.
// Actions:
//  - get_questions: returns whether user has security answers set (public, by email)
//  - verify_and_reset: verifies the three answers and sets a new password (public)
//  - admin_set_password: admin/support-admin sets any user's password
//  - admin_get_answers_status: admin lists whether a user has answers set

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "content-type": "application/json" },
  });
}

const norm = (s: string) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const body = await req.json();
    const action = body.action as string;

    // -------- public actions (no auth needed) --------
    if (action === "get_questions") {
      const email = String(body.email ?? "").toLowerCase().trim();
      if (!email) return json({ error: "Email required" }, 400);
      const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const user = list?.users?.find((u) => (u.email ?? "").toLowerCase() === email);
      if (!user) return json({ has_answers: false });
      const { data: ans } = await admin.from("security_answers").select("user_id").eq("user_id", user.id).maybeSingle();
      return json({ has_answers: !!ans });
    }

    if (action === "verify_and_reset") {
      const email = String(body.email ?? "").toLowerCase().trim();
      const mother = norm(body.mother_name ?? "");
      const teacher = norm(body.teacher_name ?? "");
      const age = norm(String(body.age ?? ""));
      const newPassword = String(body.new_password ?? "");
      if (!email || !mother || !teacher || !age || newPassword.length < 6) {
        return json({ error: "All fields required (password ≥ 6 chars)" }, 400);
      }
      const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const user = list?.users?.find((u) => (u.email ?? "").toLowerCase() === email);
      if (!user) return json({ error: "No matching account" }, 404);
      const { data: ans } = await admin.from("security_answers").select("*").eq("user_id", user.id).maybeSingle();
      if (!ans) return json({ error: "No security questions set for this account" }, 400);
      const [m, t, a] = await Promise.all([sha256(mother), sha256(teacher), sha256(age)]);
      if (m !== ans.mother_name_hash || t !== ans.teacher_name_hash || a !== ans.age_hash) {
        return json({ error: "Answers do not match" }, 401);
      }
      const { error } = await admin.auth.admin.updateUserById(user.id, { password: newPassword });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    // -------- authenticated admin actions --------
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Unauthorized" }, 401);
    const userClient = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: auth } } });
    const { data: u } = await userClient.auth.getUser();
    const callerId = u?.user?.id;
    if (!callerId) return json({ error: "Unauthorized" }, 401);
    const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", callerId);
    const isAdmin = (roles ?? []).some((r) => r.role === "admin" || r.role === "support_admin");
    if (!isAdmin) return json({ error: "Forbidden" }, 403);

    if (action === "admin_set_password") {
      const targetUserId = String(body.user_id ?? "");
      const newPassword = String(body.new_password ?? "");
      if (!targetUserId || newPassword.length < 6) return json({ error: "Invalid input" }, 400);
      const { error } = await admin.auth.admin.updateUserById(targetUserId, { password: newPassword });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "admin_get_answers_status") {
      const { data } = await admin.from("security_answers").select("user_id");
      return json({ user_ids: (data ?? []).map((r) => r.user_id) });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Server error" }, 500);
  }
});
