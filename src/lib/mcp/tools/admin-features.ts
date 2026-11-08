import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { requireAdmin, fail } from "./admin-common";

export const adminListFeatures = defineTool({
  name: "admin_list_features",
  title: "Admin: list feature switches",
  description: "Admin only. List every platform feature switch and whether it is on.",
  inputSchema: {},
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async (_i, ctx) => {
    const r = await requireAdmin(ctx);
    if (r.error) return r.error;
    const { data, error } = await r.sb.from("platform_settings").select("feature_key, label, enabled").order("label");
    if (error) return fail(error.message);
    return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: { features: data } };
  },
});

export const adminSetFeature = defineTool({
  name: "admin_set_feature",
  title: "Admin: turn a feature on/off",
  description: "Admin only. Turn a platform feature on or off for everyone (use feature_key from admin_list_features).",
  inputSchema: { feature_key: z.string().min(1).max(80), enabled: z.boolean() },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ feature_key, enabled }, ctx) => {
    const r = await requireAdmin(ctx);
    if (r.error) return r.error;
    const { data, error } = await r.sb.from("platform_settings").update({ enabled }).eq("feature_key", feature_key).select("feature_key, enabled");
    if (error) return fail(error.message);
    if (!data?.length) return fail(`No feature named ${feature_key}`);
    return { content: [{ type: "text", text: `${feature_key} is now ${enabled ? "on" : "off"}` }], structuredContent: { feature: data[0] } };
  },
});
