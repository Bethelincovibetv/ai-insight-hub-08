import { createClient } from "@supabase/supabase-js";
import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";

function sbForUser(ctx: ToolContext) {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export default defineTool({
  name: "sales_summary",
  title: "Sales summary",
  description: "Totals for sales, expenses, and profit over a date range for the signed-in user.",
  inputSchema: {
    from: z.string().describe("ISO date (inclusive)."),
    to: z.string().describe("ISO date (inclusive)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ from, to }, ctx) => {
    if (!ctx.isAuthenticated()) return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const sb = sbForUser(ctx);
    const [salesRes, expRes] = await Promise.all([
      sb.from("sales").select("total_amount,quantity,created_at").gte("created_at", from).lte("created_at", to),
      sb.from("expenses").select("amount,created_at").gte("created_at", from).lte("created_at", to),
    ]);
    if (salesRes.error) return { content: [{ type: "text", text: salesRes.error.message }], isError: true };
    if (expRes.error) return { content: [{ type: "text", text: expRes.error.message }], isError: true };
    const sales = (salesRes.data ?? []) as Array<{ total_amount: number; quantity: number }>;
    const expenses = (expRes.data ?? []) as Array<{ amount: number }>;
    const revenue = sales.reduce((s, r) => s + Number(r.total_amount ?? 0), 0);
    const units = sales.reduce((s, r) => s + Number(r.quantity ?? 0), 0);
    const expTotal = expenses.reduce((s, r) => s + Number(r.amount ?? 0), 0);
    const summary = {
      from, to,
      sales_count: sales.length,
      units_sold: units,
      revenue,
      expenses: expTotal,
      profit: revenue - expTotal,
    };
    return { content: [{ type: "text", text: JSON.stringify(summary) }], structuredContent: summary };
  },
});
