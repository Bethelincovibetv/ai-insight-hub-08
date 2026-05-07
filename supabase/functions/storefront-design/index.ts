import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { businessName, bio, address, industry } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const sys = `You are a senior brand & web designer creating a storefront site for a ${industry || "restaurant"}. Return concise, beautiful, on-brand copy and a tasteful color palette. Use OKLCH or HEX colors that are warm, appetizing, and high-contrast for restaurants.`;
    const user = `Business: ${businessName || "Unnamed"}\nDescription: ${bio || "(none)"}\nAddress: ${address || "(none)"}\n\nDesign a stunning storefront.`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [{ role: "system", content: sys }, { role: "user", content: user }],
        tools: [{
          type: "function",
          function: {
            name: "set_design",
            description: "Return storefront design tokens and copy.",
            parameters: {
              type: "object",
              properties: {
                primaryColor: { type: "string", description: "HEX color e.g. #C2410C" },
                accentColor: { type: "string" },
                bgColor: { type: "string" },
                textColor: { type: "string" },
                heroHeadline: { type: "string" },
                heroSubcopy: { type: "string" },
                tagline: { type: "string" },
                fontPair: { type: "string", description: "e.g. 'Playfair Display + Inter'" },
              },
              required: ["primaryColor", "accentColor", "bgColor", "textColor", "heroHeadline", "heroSubcopy", "tagline", "fontPair"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "set_design" } },
      }),
    });

    if (!res.ok) {
      if (res.status === 429) return new Response(JSON.stringify({ error: "Rate limited, try again shortly." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (res.status === 402) return new Response(JSON.stringify({ error: "AI credits exhausted." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const t = await res.text();
      console.error("AI error", res.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const json = await res.json();
    const args = json.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    const design = args ? JSON.parse(args) : null;
    if (!design) throw new Error("No design returned");
    return new Response(JSON.stringify({ design }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
