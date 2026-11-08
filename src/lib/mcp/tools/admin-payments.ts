import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAdmin, fail } from "./admin-common";

export const adminListPayments = defineTool({
  name: "admin_list_payment_claims",
  title: "Admin: list subscription payment proofs",
  description: "Admin only. List subscription payment proofs, optionally filtered by status (pending/approved/rejected).",
  inputSchema: { status: z.enum(["pending", "approved", "rejected"]).optional(), limit: z.number().int().min(1).max(200).default(50) },
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async ({ status, limit }, ctx) => {
    const r = await requireAdmin(ctx);
    if (r.error) return r.error;
    let q = r.sb.from("payment_claims").select("*").order("created_at", { ascending: false }).limit(limit);
    if (status) q = q.eq("status", status);
    const { data, error } = await q;
    if (error) return fail(error.message);
    return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: { claims: data } };
  },
});

export const adminFundWallet = defineTool({
  name: "admin_fund_wallet",
  title: "Admin: fund a user's wallet",
  description: "Admin only. Credit money into a user's wallet (user_id from admin_list_users). The user is notified.",
  inputSchema: {
    user_id: z.string().uuid(),
    amount: z.number().positive().max(10_000_000),
    reason: z.string().max(200).optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ user_id, amount, reason }, ctx) => {
    const r = await requireAdmin(ctx);
    if (r.error) return r.error;
    const { data, error } = await r.sb.rpc("admin_fund_user_wallet", {
      p_user_id: user_id,
      p_amount: amount,
      p_description: reason ?? "Admin funding via AI agent",
    });
    if (error) return fail(error.message);
    return { content: [{ type: "text", text: `Wallet funded: ${JSON.stringify(data)}` }], structuredContent: { result: data as unknown as Record<string, unknown> } };
  },
});
