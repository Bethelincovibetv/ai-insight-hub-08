import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { apiError, apiJson, apiOptions, authenticateApiRequest } from "@/lib/api-v1.server";

const customerInput = z.object({
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().email().max(255).nullable().optional(),
  phone: z.string().trim().max(80).nullable().optional(),
  company: z.string().trim().max(160).nullable().optional(),
  status: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
});

export const Route = createFileRoute("/api/public/v1/customers")({
  server: {
    handlers: {
      OPTIONS: async () => apiOptions(),
      GET: async ({ request }) => {
        const auth = await authenticateApiRequest(request);
        if (auth instanceof Response) return auth;
        const url = new URL(request.url);
        const requestedLimit = Number(url.searchParams.get("limit") ?? 50);
        const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(100, Math.floor(requestedLimit))) : 50;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.from("customers")
          .select("id, name, email, phone, company, status, notes, created_at, updated_at")
          .eq("user_id", auth.userId).order("created_at", { ascending: false }).limit(limit);
        if (error) return apiError("Could not load customers.", 500);
        return apiJson({ data: data ?? [] });
      },
      POST: async ({ request }) => {
        const auth = await authenticateApiRequest(request);
        if (auth instanceof Response) return auth;
        const parsed = customerInput.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return apiError("Invalid customer data. A name is required.");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.from("customers").insert({ ...parsed.data, user_id: auth.userId })
          .select("id, name, email, phone, company, status, notes, created_at, updated_at").single();
        if (error || !data) return apiError("Could not create customer.", 400);
        return apiJson({ data }, 201);
      },
    },
  },
});