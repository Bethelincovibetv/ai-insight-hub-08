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
