// Admin/owner endpoint to create or update a staff auth user with credentials.
// Uses the Supabase service role to provision the auth account so the owner can
// hand over login details directly. The corresponding business_members row is
// created/updated and tied to the new auth user.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Body =
  | {
      action: "create";
      email: string;
      password: string;
      full_name: string;
      role: "manager" | "staff" | "viewer";
      allowed_features: string[];
      salary?: number;
      salary_currency?: string;
      bank_name?: string;
      bank_account_number?: string;
      bank_account_name?: string;
    }
  | {
      action: "update_password";
      member_id: string;
      password: string;
    };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Unauthorized" }, 401);

    // verify caller
    const userClient = createClient(SUPABASE_URL, ANON, {
      global: { headers: { Authorization: auth } },
    });
    const { data: u } = await userClient.auth.getUser();
    const callerId = u?.user?.id;
    if (!callerId) return json({ error: "Unauthorized" }, 401);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const body = (await req.json()) as Body;

    if (body.action === "create") {
      const {
        email,
        password,
        full_name,
        role,
        allowed_features,
        salary = 0,
        salary_currency = "NGN",
        bank_name,
        bank_account_number,
        bank_account_name,
      } = body;

      if (!email || !password || !full_name) {
        return json({ error: "Missing required fields" }, 400);
      }

      // 1) create auth user (auto-confirmed so they can log in immediately)
      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email: email.toLowerCase().trim(),
          password,
          email_confirm: true,
          user_metadata: { full_name, business_owner_id: callerId },
        });
      if (createErr || !created?.user) {
        return json({ error: createErr?.message ?? "Failed to create user" }, 400);
      }
      const newUserId = created.user.id;

      // 2) insert membership tied to the caller (owner)
      const { error: memErr } = await admin.from("business_members").insert({
        owner_id: callerId,
        member_email: email.toLowerCase().trim(),
        member_user_id: newUserId,
        role,
        active: true,
        joined_at: new Date().toISOString(),
        full_name,
        salary,
        salary_currency,
        bank_name,
        bank_account_number,
        bank_account_name,
        allowed_features,
      });
      if (memErr) {
        // rollback auth user
        await admin.auth.admin.deleteUser(newUserId);
        return json({ error: memErr.message }, 400);
      }

      return json({ ok: true, user_id: newUserId });
    }

    if (body.action === "update_password") {
      // verify caller owns the membership
      const { data: mem } = await admin
        .from("business_members")
        .select("owner_id, member_user_id")
        .eq("id", body.member_id)
        .maybeSingle();
      if (!mem || mem.owner_id !== callerId)
        return json({ error: "Forbidden" }, 403);
      if (!mem.member_user_id) return json({ error: "Staff has no account" }, 400);

      const { error } = await admin.auth.admin.updateUserById(mem.member_user_id, {
        password: body.password,
      });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Server error" }, 500);
  }
});

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "content-type": "application/json" },
  });
}
