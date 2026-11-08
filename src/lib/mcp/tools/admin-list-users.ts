import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAdmin, fail } from "./admin-common";

export default defineTool({
  name: "admin_list_users",
  title: "Admin: list users",
  description: "Admin only. List platform users with business name and subscription status. Optional search on name/business.",
  inputSchema: {
    search: z.string().max(100).optional(),
    limit: z.number().int().min(1).max(200).default(50),
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async ({ search, limit }, ctx) => {
    const r = await requireAdmin(ctx);
    if (r.error) return r.error;
    let q = r.sb.from("profiles").select("id, full_name, business_name, industry, created_at").order("created_at", { ascending: false }).limit(limit);
    if (search) q = q.or(`full_name.ilike.%${search.replace(/[%,()]/g, "")}%,business_name.ilike.%${search.replace(/[%,()]/g, "")}%`);
    const { data: users, error } = await q;
    if (error) return fail(error.message);
    const ids = (users ?? []).map((u) => u.id);
    const { data: subs } = ids.length
      ? await r.sb.from("subscriptions").select("user_id, status, active_until").in("user_id", ids)
      : { data: [] };
    const rows = (users ?? []).map((u) => ({ ...u, subscription: subs?.find((s) => s.user_id === u.id) ?? null }));
    return { content: [{ type: "text", text: JSON.stringify(rows) }], structuredContent: { users: rows } };
  },
});
