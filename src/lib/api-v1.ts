import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const API_PREFIX = "tsai_live_";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

export function apiJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: corsHeaders() });
}

export function apiOptions() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

function sha256Hex(value: string) {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)).then((digest) =>
    Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""),
  );
}

function createPublishableClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("API access is temporarily unavailable.");

  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

export async function authenticateApiRequest(request: Request): Promise<{ userId: string } | Response> {
  const authorization = request.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer (tsai_live_[A-Za-z0-9_-]{32,})$/);
  if (!match?.[1]?.startsWith(API_PREFIX)) {
    return apiJson({ error: "A valid API key is required in the Authorization bearer header." }, 401);
  }

  const keyHash = await sha256Hex(match[1]);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: apiKey, error } = await supabaseAdmin.from("api_keys")
    .select("user_id")
    .eq("key_hash", keyHash)
    .is("revoked_at", null)
    .maybeSingle();
  if (error || !apiKey) {
    return apiJson({ error: "The API key is invalid or has been revoked." }, 401);
  }

  await supabaseAdmin.from("api_keys").update({ last_used_at: new Date().toISOString() })
    .eq("key_hash", keyHash).eq("user_id", apiKey.user_id).is("revoked_at", null);
  return { userId: apiKey.user_id };
}

export function apiError(message: string, status = 400) {
  return apiJson({ error: message }, status);
}
