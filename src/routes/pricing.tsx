import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Sparkles, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { LandingNav } from "@/components/LandingNav";
import { planPrice, type PriceSettings } from "@/lib/plans";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Track Sales AI" },
      { name: "description", content: "Simple, transparent pricing. Start with a 1-month free trial, then choose monthly, 2-month, or yearly billing." },
      { property: "og:title", content: "Pricing — Track Sales AI" },
      { property: "og:description", content: "Start free for 1 month. Then choose the plan that fits your hustle." },
    ],
  }),
  component: PricingPage,
});

const FEATURES = [
  "Unlimited customers & products",
  "Sales & stock tracking",
  "AI business insights",
  "Invoices & receipts",
  "Expense & tax tracking",
  "Team & staff access",
  "Export to spreadsheet",
  "Priority email support",
];

function PricingPage() {
  const [ps, setPs] = useState<PriceSettings | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data } = await supabase.rpc("get_public_plan_prices");
      const row = Array.isArray(data) ? data[0] : data;
      if (alive && row) setPs(row as PriceSettings);
    };
    load();
    const t = setInterval(load, 30000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => { alive = false; clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, []);

  const fmtUsd = (n: number) => `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  const fmtNgn = (n: number) => (n > 0 ? `₦${Math.round(n).toLocaleString()}` : null);

  const plans = [
    {
      key: "trial",
      name: "Free Trial",
      tagline: "Everything unlocked for 1 full month",
      priceUsd: 0,
      priceNgn: 0,
      period: "1 month free",
      cta: "Start free trial",
      highlight: false,
      badge: "No card required",
    },
    {
      key: "monthly",
      name: "Monthly",
      tagline: "Flexible, pay as you go",
      priceUsd: planPrice(ps, "monthly", "usd"),
      priceNgn: planPrice(ps, "monthly", "ngn"),
      period: "per month",
      cta: "Choose monthly",
      highlight: false,
    },
    {
      key: "2month",
      name: "2 Months",
      tagline: "Stay covered for 2 months",
      priceUsd: planPrice(ps, "2month", "usd"),
      priceNgn: planPrice(ps, "2month", "ngn"),
      period: "every 2 months",
      cta: "Choose 2 months",
      highlight: true,
      badge: "Most popular",
    },
    {
      key: "annual",
      name: "Annual",
      tagline: "Best value for committed hustlers",
      priceUsd: planPrice(ps, "annual", "usd"),
      priceNgn: planPrice(ps, "annual", "ngn"),
      period: "per year",
      cta: "Choose Annual",
      highlight: false,
      badge: "Save with Annual",
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <LandingNav />

      <section className="px-4 py-14 md:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border bg-accent/40 px-3 py-1 text-xs font-medium text-accent-foreground">
            <Sparkles className="h-3 w-3" /> Simple pricing
          </div>
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
            Start free. Grow on your terms.
          </h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Every new account gets a <strong>1-month free trial</strong> with full access. After that,
            pick the plan that fits your business. Prices are set by the admin and update automatically.
          </p>
        </div>

        <div className="mx-auto mt-12 grid max-w-6xl gap-5 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => (
            <div
              key={p.key}
              className={`relative flex flex-col rounded-3xl border bg-card p-6 shadow-sm transition-shadow hover:shadow-md ${
                p.highlight ? "border-primary ring-2 ring-primary/40" : ""
              }`}
            >
              {p.badge && (
                <div
                  className={`absolute -top-3 right-4 rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-wide ${
                    p.highlight
                      ? "bg-primary text-primary-foreground"
                      : "bg-accent text-accent-foreground border"
                  }`}
                >
                  {p.badge}
                </div>
              )}

              <h3 className="text-lg font-semibold">{p.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{p.tagline}</p>

              <div className="mt-5">
                {p.key !== "trial" && !ps ? (
                  <div className="h-10 w-28 animate-pulse rounded-md bg-muted" />
                ) : p.priceUsd === 0 ? (
                  <div className="text-4xl font-bold">Free</div>
                ) : (
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-bold">{fmtUsd(p.priceUsd)}</span>
                  </div>
                )}
                <div className="mt-1 text-xs text-muted-foreground">{p.period}</div>
                {p.priceNgn > 0 && fmtNgn(p.priceNgn) && (
                  <div className="mt-1 text-xs text-muted-foreground">≈ {fmtNgn(p.priceNgn)}</div>
                )}
              </div>

              <ul className="mt-6 flex-1 space-y-2 text-sm">
                {FEATURES.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <Button
                asChild
                className="mt-6"
                variant={p.highlight ? "default" : "outline"}
              >
                <Link to="/auth" search={{ plan: p.key } as never}>
                  {p.cta} <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          ))}
        </div>

        <p className="mx-auto mt-10 max-w-2xl text-center text-xs text-muted-foreground">
          Prices shown are live and match exactly what you pay inside your account. You can cancel anytime — your data stays yours.
        </p>

        <div className="mx-auto mt-12 max-w-3xl text-center">
          <Link to="/faq" className="text-sm font-medium text-primary hover:underline">
            Have questions? Read our FAQ →
          </Link>
        </div>
      </section>
    </div>
  );
}
