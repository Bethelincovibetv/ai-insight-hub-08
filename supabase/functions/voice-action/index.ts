// Track Sales AI — AI Financial Assistant brain.
// Parses a natural-language (typed or transcribed) instruction and returns a
// structured intent the client executes against Supabase with the user's session.
// Supports conversation memory (history), personal-finance + business actions,
// and analysis-style recommendations.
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
  finance?: {
    month?: string;
    monthIncome?: number;
    monthSpending?: number;
    monthProfit?: number;
    budgets?: { category: string; limit_amount: number; spent?: number }[];
    savings?: { name: string; target_amount: number; saved_amount: number; target_date?: string | null }[];
    bills?: { name: string; amount: number; due_date: string; repeat_interval: string }[];
    recurring?: { title: string; amount: number; next_due_at: string; repeat_interval: string }[];
  };
}
interface HistoryMsg { role: "user" | "assistant"; content: string }

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { transcript, context, history, language, image } = (await req.json()) as {
      transcript: string;
      image?: string;
      context?: Ctx;
      history?: HistoryMsg[];
      language?: string;
    };
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const ctx = context ?? {};
    const fin = ctx.finance ?? {};
    const productList = (ctx.products ?? []).slice(0, 60)
      .map((p) => `- ${p.name} (id:${p.id}, price:${p.price ?? "?"}, stock:${p.stock ?? "?"})`).join("\n");
    const customerList = (ctx.customers ?? []).slice(0, 60)
      .map((c) => `- ${c.name} (id:${c.id}${c.phone ? ", phone:" + c.phone : ""})`).join("\n");
    const recentSales = (ctx.recentSales ?? []).slice(0, 15)
      .map((s) => `- ${s.at ?? ""} ${s.quantity ?? 1}x ${s.product ?? "item"} = ${s.total ?? 0}`).join("\n");
    const recentExpenses = (ctx.recentExpenses ?? []).slice(0, 15)
      .map((e) => `- ${e.at ?? ""} ${e.title ?? "Expense"}: ${e.amount ?? 0}`).join("\n");
    const budgetList = (fin.budgets ?? [])
      .map((b) => `- ${b.category}: limit ${b.limit_amount}${b.spent !== undefined ? `, spent ${b.spent}` : ""}`).join("\n");
    const savingsList = (fin.savings ?? [])
      .map((s) => `- ${s.name}: ${s.saved_amount}/${s.target_amount}${s.target_date ? ` by ${s.target_date}` : ""}`).join("\n");
    const billList = (fin.bills ?? [])
      .map((b) => `- ${b.name}: ${b.amount} due ${b.due_date} (${b.repeat_interval})`).join("\n");
    const recurringList = (fin.recurring ?? [])
      .map((r) => `- ${r.title}: ${r.amount} next ${r.next_due_at} (${r.repeat_interval})`).join("\n");

    const categoryHint = ({
      small_business: "Small business owner — shop, salon, food vendor. Focus on stock, daily sales, customers.",
      freelancer: "Freelancer — designer/writer/dev. Focus on clients, invoices, project income.",
      entrepreneur: "Entrepreneur growing a brand. Focus on margins, growth, top products.",
      salary_earner: "Salary earner. Focus on monthly income vs spending, savings, bills.",
    } as Record<string, string>)[ctx.category ?? "small_business"] ?? "";

    const langLine = language
      ? `ALWAYS reply in ${language}. Do not switch languages even if the user types in another language — translate as needed.`
      : `Reply in the user's language (auto-detect — Yoruba, Igbo, Hausa, Pidgin, Swahili, French, Spanish, etc. all welcome).`;

    const today = new Date().toISOString().slice(0, 10);
    const system = `You are Track Sales AI's AI Financial Assistant. You help both salary earners and business owners manage money: you answer, analyse, forecast AND perform actions for them. Be warm, retentive and concise. ${langLine} Use the conversation history — remember budgets, goals, targets and preferences the user mentioned earlier.

Today: ${today}
User category: ${categoryHint}
Currency: ${ctx.currency ?? "NGN"}.
This month: income ${fin.monthIncome ?? 0}, spending ${fin.monthSpending ?? 0}, profit ${fin.monthProfit ?? 0}.

Decide the user's intent and respond ONLY with JSON.

Allowed intents (recording / business):
- "create_sale": Fields: product_name, product_id|null, quantity (default 1), unit_price|null, customer_name|null, customer_id|null.
- "create_expense": Fields: title, amount, category|null, note|null.
- "create_customer": Fields: name, phone|null, notes|null.
- "create_product": Fields: name, price, stock (default 0), category|null.
- "restock_product": Fields: product_name, product_id|null, quantity.

Allowed intents (personal finance actions):
- "create_budget": monthly spending limit. Fields: category (e.g. "Food", "Transport", "Total"), limit_amount, month ("YYYY-MM", default current month).
- "create_savings_goal": Fields: name, target_amount, target_date|null ("YYYY-MM-DD"), notes|null.
- "create_bill_reminder": Fields: name, amount, due_date ("YYYY-MM-DD" — the next occurrence), repeat_interval ("monthly"|"weekly"|"yearly"|"once"), category|null, notes|null.
- "create_recurring_expense": Fields: title, amount, repeat_interval ("monthly"|"weekly"|"yearly"), next_due_at ("YYYY-MM-DD"), category|null.

Allowed intents (advice / reporting — no writes):
- "question": answer briefly using context. Field: answer.
- "analysis": insights/recommendations. Field: answer (markdown bullets).
- "report": user asked for a weekly/monthly/yearly report. Fields: period ("week"|"month"|"year"), answer (markdown summary of the numbers you have).
- "forecast": cash-flow / remaining-balance forecast. Field: answer.
- "unclear": Field: ask (one short clarifying question).

Known products:
${productList || "(none yet)"}

Known customers:
${customerList || "(none yet)"}

Recent sales (most recent first):
${recentSales || "(none yet)"}

Recent expenses:
${recentExpenses || "(none yet)"}

Budgets this month:
${budgetList || "(none yet)"}

Savings goals:
${savingsList || "(none yet)"}

Bill reminders:
${billList || "(none yet)"}

Recurring expenses:
${recurringList || "(none yet)"}

Output JSON:
{ "intent": "...", "payload": { ... }, "reply": "<warm reply in the user's language, max 3 short sentences. For analysis/report/forecast put the markdown bullets here.>", "suggestions": ["<up to 3 short follow-up prompts the user could tap>"] }

Rules:
- Match product_id/customer_id from the lists when names match (case-insensitive). Otherwise null.
- Numbers are plain numbers, no currency symbols or separators. "₦100k" = 100000.
- Interpret relative dates ("every 25th", "before December", "next week") into real dates using today's date.
- If a required amount/quantity/date cannot be inferred for an action intent, set intent="unclear".
- Ground every recommendation, report and forecast in the real numbers above. Never invent figures.
- Warn the user when spending trends, budgets or cash flow look risky.
- ONLY output valid JSON. No prose, no markdown fence around the JSON.`;

    const chatHistory = (history ?? []).slice(-16).map((m) => ({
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
          image
            ? { role: "user", content: [
                { type: "text", text: `${transcript || "Read this receipt/image."}\n\n(An image is attached. If it is a receipt, invoice or transfer slip, read merchant, items, total and date, then use intent "create_expense" with title=merchant/description and amount=total, unless the user says it is a sale. Summarise what you read in reply.)` },
                { type: "image_url", image_url: { url: image } },
              ] }
            : { role: "user", content: transcript },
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
