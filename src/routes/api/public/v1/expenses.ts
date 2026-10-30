import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { apiError, apiJson, apiOptions, authenticateApiRequest } from "@/lib/api-v1.server";

const expenseInput = z.object({
  title: z.string().trim().min(1).max(200),
  amount: z.number().finite().positive().max(1_000_000_000),
  category: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  spent_at: z.string().datetime({ offset: true }).optional(),
});

export const Route = createFileRoute("/api/public/v1/expenses")({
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
        const { data, error } = await supabaseAdmin.from("expenses")
          .select("id, title, category, amount, notes, spent_at, created_at, updated_at")
          .eq("user_id", auth.userId).order("spent_at", { ascending: false }).limit(limit);
        if (error) return apiError("Could not load expenses.", 500);
        return apiJson({ data: data ?? [] });
      },
      POST: async ({ request }) => {
        const auth = await authenticateApiRequest(request);
        if (auth instanceof Response) return auth;
        const parsed = expenseInput.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return apiError("Invalid expense data. Provide a title and positive amount.");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.from("expenses").insert({ ...parsed.data, user_id: auth.userId })
          .select("id, title, category, amount, notes, spent_at, created_at, updated_at").single();
        if (error || !data) return apiError("Could not create expense.", 400);
        return apiJson({ data }, 201);
      },
    },
  },
});