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
  name: "create_sale",
  title: "Record a sale",
  description: "Record a new sale for a product owned by the signed-in user. Deducts stock automatically via app triggers if configured.",
  inputSchema: {
    product_id: z.string().uuid().describe("Product ID from list_products."),
    quantity: z.number().int().min(1),
    unit_price: z.number().nonnegative().describe("Price per unit charged."),
    customer_id: z.string().uuid().optional(),
    note: z.string().optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ product_id, quantity, unit_price, customer_id, note }, ctx) => {
    if (!ctx.isAuthenticated()) return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const row: Record<string, unknown> = {
      user_id: ctx.getUserId(),
      product_id,
      quantity,
      unit_price,
      total_amount: quantity * unit_price,
    };
    if (customer_id) row.customer_id = customer_id;
    if (note) row.note = note;
    const { data, error } = await sbForUser(ctx).from("sales").insert(row).select().single();
    return error
      ? { content: [{ type: "text", text: error.message }], isError: true }
      : { content: [{ type: "text", text: `Sale recorded: ${JSON.stringify(data)}` }], structuredContent: { sale: data } };
  },
});
