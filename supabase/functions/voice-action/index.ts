// Parses a natural-language (typed or transcribed) user instruction and returns
// a structured intent the client can execute against Supabase with the user's session.
// Supports conversation memory (history) and analysis-style recommendations.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface Ctx {
  products?: { id: string; name: string; price?: number; stock?: number }[];
  customers?: { id: string; name: string; phone?: string | null }[];
  currency?: string;
  category?: string;
  recentSales?: { product?: string; quantity?: number; total?: number; at?: string }[];
  recentExpenses?: { title?: string; amount?: number; at?: string }[];
}
interface HistoryMsg { role: "user" | "assistant"; content: string }

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { transcript, context, history, language } = (await req.json()) as {
      transcript: string;
      context?: Ctx;
      history?: HistoryMsg[];
      language?: string;
    };
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const ctx = context ?? {};
    const productList = (ctx.products ?? []).slice(0, 60)
      .map((p) => `- ${p.name} (id:${p.id}, price:${p.price ?? "?"}, stock:${p.stock ?? "?"})`).join("\n");
    const customerList = (ctx.customers ?? []).slice(0, 60)
      .map((c) => `- ${c.name} (id:${c.id}${c.phone ? ", phone:" + c.phone : ""})`).join("\n");
    const recentSales = (ctx.recentSales ?? []).slice(0, 15)
      .map((s) => `- ${s.at ?? ""} ${s.quantity ?? 1}x ${s.product ?? "item"} = ${s.total ?? 0}`).join("\n");
    const recentExpenses = (ctx.recentExpenses ?? []).slice(0, 15)
      .map((e) => `- ${e.at ?? ""} ${e.title ?? "Expense"}: ${e.amount ?? 0}`).join("\n");

    const categoryHint = ({
      small_business: "Small business owner — shop, salon, food vendor. Focus on stock, daily sales, customers.",
      freelancer: "Freelancer — designer/writer/dev. Focus on clients, invoices, project income.",
      entrepreneur: "Entrepreneur growing a brand. Focus on margins, growth, top products.",
      salary_earner: "Salary earner. Focus on monthly income vs spending, savings, bills.",
    } as Record<string, string>)[ctx.category ?? "small_business"] ?? "";

    const langLine = language
      ? `ALWAYS reply in ${language}. Do not switch languages even if the user types in another language — translate as needed.`
      : `Reply in the user's language (auto-detect — Yoruba, Igbo, Hausa, Pidgin, Swahili, French, Spanish, etc. all welcome).`;
    const system = `You are Track Sales AI's smart assistant. Be warm, retentive, and concise. ${langLine} Remember the conversation history when answering.

User category: ${categoryHint}
Currency: ${ctx.currency ?? "NGN"}.

Decide the user's intent and respond ONLY with JSON.

Allowed intents:
- "create_expense": user paid for something. Fields: title, amount, category|null, note|null.
- "create_customer": Fields: name, phone|null, notes|null.
- "create_product": Fields: name, price, stock (default 0), category|null.
- "restock_product": Fields: product_name, product_id|null, quantity.
- "question": user asked a question — answer briefly using context. Field: answer.
- "analysis": user wants insights/recommendations — analyse and give 2-4 bullet recommendations. Field: answer (markdown bullets).
- "unclear": Field: ask (one short clarifying question).

IMPORTANT: NEVER recommend or attempt to record a sale from chat. Sales must
be entered on the Sales page to avoid wrong records. If the user says they
sold something, respond warmly and tell them to open the Sales page to log it.
Use "question" intent with a short answer directing them to Sales.

Known products:
${productList || "(none yet)"}

Known customers:
${customerList || "(none yet)"}

Recent sales (most recent first):
${recentSales || "(none yet)"}

Recent expenses:
${recentExpenses || "(none yet)"}

Output JSON: { "intent": "...", "payload": { ... }, "reply": "<warm reply in user's language, max 2 short sentences. For analysis intent include the bullet recommendations here.>" }

Rules:
- Match product_id/customer_id from the lists when names match (case-insensitive). Otherwise null.
- Numbers are plain numbers, no symbols.
- If quantity/price/amount cannot be inferred for a recording intent, set intent="unclear".
- For analysis, ground every recommendation in the recent sales/expenses or product data.
- ONLY output valid JSON. No prose, no markdown around the JSON.`;

    const chatHistory = (history ?? []).slice(-12).map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    }));

    const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: system },
          ...chatHistory,
          { role: "user", content: transcript },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (r.status === 429) return new Response(JSON.stringify({ error: "Rate limit, try again in a moment." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    if (r.status === 402) return new Response(JSON.stringify({ error: "AI credits exhausted." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    if (!r.ok) {
      const t = await r.text();
      return new Response(JSON.stringify({ error: "AI gateway error", detail: t }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const data = await r.json();
    const raw = data.choices?.[0]?.message?.content ?? "{}";
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { parsed = { intent: "unclear", payload: {}, reply: "Sorry, I didn't catch that. Could you say it again?" }; }
    return new Response(JSON.stringify(parsed), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
