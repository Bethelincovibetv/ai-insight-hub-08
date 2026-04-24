import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_PUBLISHABLE_KEY =
      Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");

    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");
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

    const { question } = await req.json();
    if (typeof question !== "string" || question.length > 500) {
      return new Response(JSON.stringify({ error: "Invalid question" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;

    const [customersRes, productsRes, salesRes] = await Promise.all([
      supabase.from("customers").select("name, status, company, created_at").eq("user_id", userId),
      supabase.from("products").select("name, sku, price, cost, stock, low_stock_threshold, category").eq("user_id", userId),
      supabase
        .from("sales")
        .select("quantity, unit_price, total, sold_at, products(name), customers(name)")
        .eq("user_id", userId)
        .order("sold_at", { ascending: false })
        .limit(200),
    ]);

    const summary = {
      customers: customersRes.data ?? [],
      products: productsRes.data ?? [],
      recent_sales: salesRes.data ?? [],
      totals: {
        customers_count: customersRes.data?.length ?? 0,
        products_count: productsRes.data?.length ?? 0,
        revenue: (salesRes.data ?? []).reduce(
          (s: number, r: { total: number }) => s + Number(r.total ?? 0),
          0,
        ),
        sales_count: salesRes.data?.length ?? 0,
      },
    };

    const systemPrompt = `You are a friendly business advisor helping a small business owner who may not be technical.
Use ONLY the provided business data to answer. Keep your reply under 180 words.

Formatting rules (very important):
- Write in plain, simple English that a beginner can understand.
- DO NOT use any markdown symbols. No asterisks (*), no underscores (_), no pound signs (#), no backticks.
- DO NOT bold or italicize text with symbols.
- Use short paragraphs and simple dash bullets ("- ") when listing items.
- Spell out numbers naturally (for example: "Revenue is $1,240 from 18 sales").

What to cover:
- A direct answer to the question first, in one or two sentences.
- Two or three key observations from the data (top sellers, low stock, slow customers, etc.).
- One clear next step the owner can take today.

If the data is too small to give a confident answer, say so kindly and suggest what to track next.`;

    const userPrompt = `Question: ${question}

Business data (JSON):
${JSON.stringify(summary).slice(0, 12000)}`;

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!aiRes.ok) {
      if (aiRes.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit reached. Please try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (aiRes.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Add credits in Settings → Workspace → Usage." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const t = await aiRes.text();
      console.error("AI gateway error", aiRes.status, t);
      return new Response(JSON.stringify({ error: "AI service error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const json = await aiRes.json();
    const answer = json.choices?.[0]?.message?.content ?? "No response.";

    return new Response(JSON.stringify({ answer }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("insights error", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
