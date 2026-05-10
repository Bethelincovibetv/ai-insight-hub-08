// Tax assistant — uses Lovable AI to explain a calculation and answer questions.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { question, context } = await req.json();
    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) return new Response(JSON.stringify({ error: "Missing LOVABLE_API_KEY" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const sys = `You are a friendly small-business tax assistant. Be concise (max 5 short paragraphs or bullets).
Use the provided calculation context. Always remind the user this is an estimate, not legal/tax advice.
If the user asks "explain", give a plain-English breakdown of how the tax was calculated.
If they ask about deductions, suggest common categories they could legitimately claim for their region.`;

    const userMsg = `CALCULATION CONTEXT (JSON):\n${JSON.stringify(context, null, 2)}\n\nUSER QUESTION: ${question || "Explain my tax estimate and suggest ways to reduce it legally."}`;

    const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [{ role: "system", content: sys }, { role: "user", content: userMsg }],
      }),
    });
    if (r.status === 429) return new Response(JSON.stringify({ error: "Rate limit. Try again shortly." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    if (r.status === 402) return new Response(JSON.stringify({ error: "AI credits exhausted. Add credits in Lovable settings." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    if (!r.ok) return new Response(JSON.stringify({ error: `AI error ${r.status}` }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const data = await r.json();
    const answer = data?.choices?.[0]?.message?.content ?? "No response.";
    return new Response(JSON.stringify({ answer }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as Error).message) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
