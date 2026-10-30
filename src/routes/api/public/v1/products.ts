import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { apiError, apiJson, apiOptions, authenticateApiRequest } from "@/lib/api-v1.server";

const productInput = z.object({
  name: z.string().trim().min(1).max(160),
  sku: z.string().trim().max(80).nullable().optional(),
  price: z.number().finite().min(0).max(1_000_000_000).optional(),
  cost: z.number().finite().min(0).max(1_000_000_000).optional(),
  stock: z.number().int().min(0).max(1_000_000_000).optional(),
  low_stock_threshold: z.number().int().min(0).max(1_000_000_000).optional(),
  category: z.string().trim().max(100).nullable().optional(),
  description: z.string().trim().max(4000).nullable().optional(),
});

export const Route = createFileRoute("/api/public/v1/products")({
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
        const { data, error } = await supabaseAdmin.from("products")
          .select("id, name, sku, price, cost, stock, low_stock_threshold, category, description, is_available, created_at, updated_at")
          .eq("user_id", auth.userId).order("created_at", { ascending: false }).limit(limit);
        if (error) return apiError("Could not load products.", 500);
        return apiJson({ data: data ?? [] });
      },
      POST: async ({ request }) => {
        const auth = await authenticateApiRequest(request);
        if (auth instanceof Response) return auth;
        const parsed = productInput.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return apiError("Invalid product data. Provide a name and valid numeric values.");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.from("products").insert({ ...parsed.data, user_id: auth.userId })
          .select("id, name, sku, price, cost, stock, low_stock_threshold, category, description, is_available, created_at, updated_at").single();
        if (error || !data) return apiError("Could not create product.", 400);
        return apiJson({ data }, 201);
      },
    },
  },
});