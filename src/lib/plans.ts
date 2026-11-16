/** Shared subscription plan catalogue. Prices derive from the admin-set monthly rate. */
export interface PlanDef {
  key: string;
  name: string;
  months: number;
  tagline: string;
  badge?: string;
  highlight?: boolean;
}

export const PLANS: PlanDef[] = [
  { key: "monthly", name: "Monthly", months: 1, tagline: "Flexible, pay as you go" },
  { key: "2month", name: "2 Months", months: 2, tagline: "Stay covered for 2 months", badge: "Most popular", highlight: true },
  { key: "annual", name: "Annual", months: 12, tagline: "Best value for committed hustlers", badge: "Save with Annual" },
];

export function planByKey(key: string | null | undefined): PlanDef {
  return PLANS.find((p) => p.key === key) ?? PLANS[0]!;
}

export function planMonths(key: string | null | undefined): number {
  return planByKey(key).months;
}

/** Price settings row shape (only the price fields). */
export interface PriceSettings {
  amount_ngn?: number | null; amount_usd?: number | null;
  price_monthly_ngn?: number | null; price_2month_ngn?: number | null; price_annual_ngn?: number | null;
  price_monthly_usd?: number | null; price_2month_usd?: number | null; price_annual_usd?: number | null;
}

/** Admin-set plan price; falls back to monthly rate × months when a plan price is blank. */
export function planPrice(s: PriceSettings | null | undefined, key: string, currency: "ngn" | "usd"): number {
  if (!s) return 0;
  const k = (key === "2month" || key === "annual" ? key : "monthly") as "monthly" | "2month" | "annual";
  const explicit = s[`price_${k}_${currency}` as keyof PriceSettings];
  if (explicit !== null && explicit !== undefined && Number(explicit) > 0) return Number(explicit);
  return Number(s[`amount_${currency}`] ?? 0) * planMonths(k);
}
