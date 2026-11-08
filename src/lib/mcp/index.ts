import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listProducts from "./tools/list-products";
import listSales from "./tools/list-sales";
import listCustomers from "./tools/list-customers";
import listExpenses from "./tools/list-expenses";
import salesSummary from "./tools/sales-summary";
import createSale from "./tools/create-sale";
import adminListUsers from "./tools/admin-list-users";
import { adminListFeatures, adminSetFeature } from "./tools/admin-features";
import { adminListPayments, adminFundWallet } from "./tools/admin-payments";

// Direct Supabase host — the published SUPABASE_URL is a proxy that mcp-js rejects.
const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "track-sales-ai-mcp",
  title: "Track Sales AI",
  version: "0.1.0",
  instructions:
    "Tools for a small-business sales & inventory app. Use list_products/list_sales/list_customers/list_expenses to read the signed-in user's data, sales_summary for revenue/profit totals in a date range, and create_sale to record a new sale. All tools act as the signed-in user via Supabase RLS. Tools prefixed admin_ only work for platform admins: list users, list/toggle feature switches, review payment proofs, and fund user wallets.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [listProducts, listSales, listCustomers, listExpenses, salesSummary, createSale, adminListUsers, adminListFeatures, adminSetFeature, adminListPayments, adminFundWallet],
});
