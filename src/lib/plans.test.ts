import { describe, it, expect } from "vitest";
import { planPrice } from "./plans";

describe("planPrice", () => {
  it("uses the admin-set plan price when given", () => {
    expect(planPrice({ amount_ngn: 1500, price_annual_ngn: 15000 }, "annual", "ngn")).toBe(15000);
  });
  it("falls back to monthly rate times months when blank", () => {
    expect(planPrice({ amount_ngn: 1500, price_annual_ngn: null }, "annual", "ngn")).toBe(18000);
  });
});
