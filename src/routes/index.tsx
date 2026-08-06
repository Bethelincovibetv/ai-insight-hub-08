import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sparkles, Users, Package, TrendingUp, BarChart3, ShieldCheck, ArrowRight, FileSpreadsheet, Briefcase, Wallet, Store, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import heroImage from "@/assets/hero-dashboard-mockup.jpg";
import ownerImage from "@/assets/owner-portrait.jpg";
import stockImage from "@/assets/feature-stock.jpg";
import aiImage from "@/assets/feature-ai.jpg";

import { SocialFollow } from "@/components/SocialFollow";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { LandingNav } from "@/components/LandingNav";
import { DashboardMockup } from "@/components/DashboardMockup";

function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Track Sales AI — AI CRM & Sales Tracker for Small Business" },
      { name: "description", content: "Run your hustle with clarity. Track Sales AI helps small businesses manage customers, products, stock and sales with AI-powered insights. Book a demo today." },
      { property: "og:title", content: "Track Sales AI — AI CRM & Sales Tracker" },
      { property: "og:description", content: "AI-powered CRM for small business. Manage customers, stock and sales in one simple app." },
      { property: "og:image", content: "/og-image.png" },
      { rel: "canonical", href: "https://tracksalesai.com/" } as never,
    ],
    links: [{ rel: "canonical", href: "https://tracksalesai.com/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "Track Sales AI",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web, iOS, Android",
          description: "AI-powered CRM and sales tracker for small businesses.",
          offers: [
            { "@type": "Offer", price: "1", priceCurrency: "USD", name: "Monthly subscription" },
            { "@type": "Offer", price: "12", priceCurrency: "USD", name: "Yearly subscription" },
          ],
          aggregateRating: { "@type": "AggregateRating", ratingValue: "4.9", reviewCount: "120" },
        }),
      },
    ],
  }),
  component: Landing,
});

const features = [
  { icon: Users, title: "All your customers in one place", desc: "Save names, phones, and notes. Never lose a contact again." },
  { icon: Package, title: "Know your stock at a glance", desc: "See what you have, what's selling, and what's running low." },
  { icon: TrendingUp, title: "Track income and expenses easily", desc: "Record sales and spending in seconds. Your books stay clean." },
  { icon: Sparkles, title: "Ask the AI about your business", desc: "In plain English. Get answers without spreadsheets." },
  { icon: FileSpreadsheet, title: "Clear reports, tax-ready", desc: "Generate financial reports anytime and stay ready for taxes without stress." },
  { icon: BarChart3, title: "A simple, clear dashboard", desc: "Revenue, top products, and alerts — easy to read." },
  { icon: ShieldCheck, title: "Your data stays private", desc: "Only you can see your business. Locked down by default." },
];

const steps = [
  { n: 1, title: "Set up your business", desc: "Add your products, customers, and starting stock in minutes." },
  { n: 2, title: "Track income and expenses", desc: "Record sales and spending as they happen. Books update in real time." },
  { n: 3, title: "Ask the AI for advice", desc: "What's selling? Who hasn't bought lately? Get clear answers." },
];


function Landing() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { isEnabled } = usePlatformSettings();
  const [heroVideoId, setHeroVideoId] = useState<string | null>(null);
  const [heroMedia, setHeroMedia] = useState<{ type: string; url: string | null }>({ type: "youtube", url: null });

  useEffect(() => {
    if (!loading && user) navigate({ to: "/dashboard" });
  }, [user, loading, navigate]);

  useEffect(() => {
    supabase
      .from("landing_settings")
      .select("hero_video_url, hero_media_url, hero_media_type")
      .eq("id", true)
      .maybeSingle()
      .then(({ data }) => {
        setHeroVideoId(extractYouTubeId(data?.hero_video_url ?? ""));
        setHeroMedia({ type: data?.hero_media_type ?? "youtube", url: data?.hero_media_url ?? null });
      });
  }, []);


  return (
    <div className="min-h-screen bg-background">
      <LandingNav />


      {/* Hero */}
      <section className="px-4 py-16 md:py-24">
        <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border bg-accent/40 px-3 py-1 text-xs font-medium text-accent-foreground">
              <Sparkles className="h-3 w-3" /> For small businesses, freelancers, entrepreneurs & salary earners
            </div>
            <h1 className="text-4xl font-bold tracking-tight md:text-6xl">
              Run your hustle with{" "}
              <span
                className="bg-clip-text text-transparent"
                style={{ backgroundImage: "var(--gradient-primary)" }}
              >
                clarity
              </span>
            </h1>
            <p className="mt-6 text-lg text-muted-foreground">
              Your smart money companion built for small businesses, freelancers, entrepreneurs and
              salary earners. Track income and expenses, manage your bookkeeping, generate clear
              financial reports and stay tax-ready — all in one simple tool. Run your hustle smarter.
              Track everything. Grow faster.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="shadow-lg">
                <Link to="/contact">
                  Book a demo <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>

            {/* Live dashboard mockup under Book a demo */}
            <div className="mt-6">
              <DashboardMockup />
            </div>

            <div className="mt-6 rounded-xl border bg-card p-5 text-sm">
              <p className="font-semibold text-foreground">What to expect in the Demo session?</p>
              <ol className="mt-3 space-y-3 text-muted-foreground list-decimal pl-5">
                <li>
                  You speak to a customer care support on a video call who would help you understand
                  how TracksalesAI helps your business growth and expansion.
                </li>
                <li>
                  You sign up and <strong className="text-foreground">start your 1-month free trial</strong> —
                  no card required. You get full access to every feature for the whole month.
                </li>
                <li>
                  After the free trial, you choose a plan that fits your business on the{" "}
                  <Link to="/pricing" className="font-medium text-primary hover:underline">Pricing page</Link>.
                </li>
                <li>
                  You keep using TracksalesAI to grow your business.
                </li>
              </ol>
            </div>
          </div>
          <div className="relative">
            {heroMedia.type === "video" && heroMedia.url ? (
              <video src={heroMedia.url} autoPlay muted loop playsInline className="aspect-video w-full rounded-2xl border object-cover shadow-2xl" />
            ) : heroMedia.type === "image" && heroMedia.url ? (
              <img src={heroMedia.url} alt="Track Sales AI hero" className="rounded-2xl border shadow-2xl" />
            ) : heroVideoId ? (
              <div className="overflow-hidden rounded-2xl border shadow-2xl aspect-video bg-black">
                <iframe
                  src={`https://www.youtube.com/embed/${heroVideoId}?rel=0`}
                  title="Track Sales AI intro video"
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full"
                />
              </div>
            ) : (
              <img src={heroImage} alt="Track Sales AI business dashboard preview" width={1536} height={1024} className="rounded-2xl border shadow-2xl" />
            )}
          </div>
        </div>
      </section>


      {/* Who it's for — categories with templates */}
      <section id="who-its-for" className="scroll-mt-28 bg-muted/30 px-4 py-16">
        <div className="mx-auto max-w-6xl">
          <div className="mb-10 text-center">
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Built for the way you earn</h2>
            <p className="mt-3 text-muted-foreground">Pick the template that matches you — we set it up so you can start in minutes.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Store, title: "Small business owners",
                desc: "Shops, salons, food vendors — track sales, stock and customers.",
                items: ["Products & stock", "Customers & orders", "Daily sales reports"],
              },
              {
                icon: Briefcase, title: "Freelancers",
                desc: "Designers, writers, developers — invoice clients and track income.",
                items: ["Client list", "Invoices & payments", "Income reports"],
              },
              {
                icon: UserCheck, title: "Entrepreneurs",
                desc: "Side-hustles and growing brands — see what's working in one view.",
                items: ["Multi-product tracking", "Expense control", "AI growth insights"],
              },
              {
                icon: Wallet, title: "Salary earners",
                desc: "Track your salary, side income and spending. Stay on top of your money.",
                items: ["Monthly income log", "Bills & expenses", "Savings & tax-ready reports"],
              },
            ].map(({ icon: Icon, title, desc, items }) => (
              <div key={title} className="flex flex-col rounded-2xl border bg-card p-6 shadow-sm">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg text-primary-foreground" style={{ background: "var(--gradient-primary)" }}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
                <ul className="mt-4 space-y-1.5 text-xs text-foreground">
                  {items.map((it) => (
                    <li key={it} className="flex gap-2"><span className="text-primary">✓</span>{it}</li>
                  ))}
                </ul>
                <Button asChild size="sm" variant="outline" className="mt-4">
                  <Link to="/auth" search={{ next: undefined }}>Use this template</Link>
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      {isEnabled("landing_how_it_works") && (
        <section id="how-it-works" className="scroll-mt-28 bg-muted/30 px-4 py-16">
          <div className="mx-auto max-w-6xl">
            <div className="mb-10 text-center">
              <h2 className="text-3xl font-bold tracking-tight md:text-4xl">How it works</h2>
              <p className="mt-3 text-muted-foreground">Four simple steps. No training needed.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {steps.map((s) => (
                <div key={s.n} className="rounded-2xl border bg-card p-6">
                  <div
                    className="mb-3 flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold text-primary-foreground"
                    style={{ background: "var(--gradient-primary)" }}
                  >
                    {s.n}
                  </div>
                  <h3 className="font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Features */}
      {isEnabled("landing_features") && (
        <section id="features" className="scroll-mt-28 px-4 py-16">
          <div className="mx-auto max-w-6xl">
            <div className="mb-10 text-center">
              <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Everything you need to grow</h2>
              <p className="mt-3 text-muted-foreground">Made for small businesses, freelancers, and entrepreneurs.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, desc }) => (
                <div
                  key={title}
                  className="rounded-2xl border bg-card p-6 transition-shadow hover:shadow-md"
                >
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Image showcase */}
      <section id="showcase" className="scroll-mt-28 bg-muted/30 px-4 py-16">
        <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2">
          <img
            src={ownerImage}
            alt="Small business owner reviewing sales charts on a tablet"
            loading="lazy"
            width={1024}
            height={1024}
            className="rounded-2xl border shadow-lg"
          />
          <div>
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              Built so anyone can run their hustle
            </h2>
            <p className="mt-4 text-muted-foreground">
              Whether you're a small business owner, freelancer, or growing entrepreneur — Track Sales AI
              keeps your bookkeeping, sales, and reports organized in one place. No tech skills needed.
              The buttons are big, the words are plain, and help is always one tap away.
            </p>
            <ul className="mt-6 space-y-3 text-sm">
              <li className="flex gap-2"><span className="text-primary">✓</span> Track income and expenses without spreadsheets.</li>
              <li className="flex gap-2"><span className="text-primary">✓</span> Generate clear financial reports in one click.</li>
              <li className="flex gap-2"><span className="text-primary">✓</span> Stay tax-ready all year long.</li>
              <li className="flex gap-2"><span className="text-primary">✓</span> Works on any phone, tablet, or computer.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Stock + AI image strip */}
      <section id="ai" className="scroll-mt-28 px-4 py-16">
        <div className="mx-auto grid max-w-6xl gap-6 md:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border bg-card">
            <img src={stockImage} alt="Inventory boxes" loading="lazy" width={1024} height={768} className="h-48 w-full object-cover" />
            <div className="p-6">
              <h3 className="text-lg font-semibold">Never lose track of stock</h3>
              <p className="mt-2 text-sm text-muted-foreground">Every sale updates your inventory. Get warned before items run out.</p>
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl border bg-card">
            <img src={aiImage} alt="AI assistant" loading="lazy" width={1024} height={768} className="h-48 w-full object-cover" />
            <div className="p-6">
              <h3 className="text-lg font-semibold">An AI that talks like a friend</h3>
              <p className="mt-2 text-sm text-muted-foreground">Ask questions normally. No jargon, no confusing reports.</p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section id="get-started" className="scroll-mt-28 px-4 py-20">
        <div className="mx-auto max-w-3xl rounded-3xl border bg-card p-10 text-center shadow-lg">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Ready to take control?</h2>
          <p className="mt-3 text-muted-foreground">
            Join other small business owners using Track Sales AI to grow with confidence.
          </p>
          <Button asChild size="lg" className="mt-6 shadow-lg">
            <Link to="/contact">
              Book a demo <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>

      {isEnabled("landing_social") && (
        <section className="border-t bg-muted/20 px-4 py-14">
          <SocialFollow heading="Follow us" subheading="Tips, updates, and stories from real businesses — delivered where you already scroll." />
        </section>
      )}

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} Track Sales AI
      </footer>
    </div>
  );
}
