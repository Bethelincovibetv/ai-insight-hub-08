import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { apiError, apiJson, apiOptions, authenticateApiRequest } from "@/lib/api-v1";

const saleInput = z.object({
  product_id: z.string().uuid().nullable().optional(),
  customer_id: z.string().uuid().nullable().optional(),
  quantity: z.number().int().positive().max(1_000_000),
  unit_price: z.number().finite().min(0).max(1_000_000_000),
  total: z.number().finite().min(0).max(1_000_000_000),
  status: z.string().trim().max(40).optional(),
  sold_at: z.string().datetime({ offset: true }).optional(),
});

export const Route = createFileRoute("/api/public/v1/sales")({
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
        const { data, error } = await supabaseAdmin.from("sales")
          .select("id, product_id, customer_id, quantity, unit_price, total, status, sold_at, created_at")
          .eq("user_id", auth.userId).order("sold_at", { ascending: false }).limit(limit);
        if (error) return apiError("Could not load sales.", 500);
        return apiJson({ data: data ?? [] });
      },
      POST: async ({ request }) => {
        const auth = await authenticateApiRequest(request);
        if (auth instanceof Response) return auth;
        const parsed = saleInput.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return apiError("Invalid sale data. Provide a positive quantity and valid amounts.");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        if (parsed.data.product_id) {
          const { data: product } = await supabaseAdmin.from("products").select("id")
            .eq("id", parsed.data.product_id).eq("user_id", auth.userId).maybeSingle();
          if (!product) return apiError("The selected product was not found in your account.");
        }
        if (parsed.data.customer_id) {
          const { data: customer } = await supabaseAdmin.from("customers").select("id")
            .eq("id", parsed.data.customer_id).eq("user_id", auth.userId).maybeSingle();
          if (!customer) return apiError("The selected customer was not found in your account.");
        }
        const { data, error } = await supabaseAdmin.from("sales").insert({ ...parsed.data, user_id: auth.userId })
          .select("id, product_id, customer_id, quantity, unit_price, total, status, sold_at, created_at").single();
        if (error || !data) return apiError("Could not record sale.", 400);
        return apiJson({ data }, 201);
      },
    },
  },
});