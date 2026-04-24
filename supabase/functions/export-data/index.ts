import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function csvEscape(val: unknown): string {
  if (val === null || val === undefined) return "";
  const s = String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  const header = columns.join(",");
  const body = rows
    .map((r) => columns.map((c) => csvEscape(r[c])).join(","))
    .join("\n");
  return header + "\n" + body;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_PUBLISHABLE_KEY =
      Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
      throw new Error("Supabase env vars missing");
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;

    const [productsRes, customersRes, salesRes] = await Promise.all([
      supabase
        .from("products")
        .select("name, sku, category, price, cost, stock, low_stock_threshold, created_at")
        .eq("user_id", userId)
        .order("name"),
      supabase
        .from("customers")
        .select("name, email, phone, company, status, notes, created_at")
        .eq("user_id", userId)
        .order("name"),
      supabase
        .from("sales")
        .select("sold_at, quantity, unit_price, total, status, products(name), customers(name)")
        .eq("user_id", userId)
        .order("sold_at", { ascending: false }),
    ]);

    const products = productsRes.data ?? [];
    const customers = customersRes.data ?? [];
    const sales = (salesRes.data ?? []).map((s: Record<string, unknown>) => ({
      sold_at: s.sold_at,
      product: (s.products as { name?: string } | null)?.name ?? "",
      customer: (s.customers as { name?: string } | null)?.name ?? "",
      quantity: s.quantity,
      unit_price: s.unit_price,
      total: s.total,
      status: s.status,
    }));

    const productsCsv = toCsv(products as Record<string, unknown>[], [
      "name", "sku", "category", "price", "cost", "stock", "low_stock_threshold", "created_at",
    ]);
    const customersCsv = toCsv(customers as Record<string, unknown>[], [
      "name", "email", "phone", "company", "status", "notes", "created_at",
    ]);
    const salesCsv = toCsv(sales, [
      "sold_at", "product", "customer", "quantity", "unit_price", "total", "status",
    ]);

    const sheets: Record<string, string> = {
      "PulseCRM_Products.csv": productsCsv,
      "PulseCRM_Customers.csv": customersCsv,
      "PulseCRM_Sales.csv": salesCsv,
    };

    return new Response(JSON.stringify({ sheets, generated_at: new Date().toISOString() }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("export-data error", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
