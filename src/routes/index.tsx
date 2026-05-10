import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Sparkles, Users, Package, TrendingUp, BarChart3, ShieldCheck, ArrowRight, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import heroImage from "@/assets/hero.png";
import ownerImage from "@/assets/owner-portrait.jpg";
import stockImage from "@/assets/feature-stock.jpg";
import aiImage from "@/assets/feature-ai.jpg";
import logo from "@/assets/logo.png";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Track Sales AI — AI CRM & Sales Tracker for Small Business" },
      { name: "description", content: "Run your shop with clarity. Track Sales AI helps small businesses manage customers, products, stock and sales with AI-powered insights. Book a demo today." },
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
  { icon: TrendingUp, title: "Record sales in seconds", desc: "Just pick a product, add a quantity, and you're done." },
  { icon: Sparkles, title: "Ask the AI about your business", desc: "In plain English. Get answers without spreadsheets." },
  { icon: FileSpreadsheet, title: "Download as a spreadsheet", desc: "Export your data anytime to share with your accountant." },
  { icon: BarChart3, title: "A simple, clear dashboard", desc: "Revenue, top products, and alerts — easy to read." },
  { icon: ShieldCheck, title: "Your data stays private", desc: "Only you can see your business. Locked down by default." },
];

const steps = [
  { n: 1, title: "Sign up free", desc: "Create your account in under a minute. Add your business name and photo." },
  { n: 2, title: "Add what you sell", desc: "List your products and current stock. Add your customers as you go." },
  { n: 3, title: "Record sales as they happen", desc: "Stock updates automatically. Your dashboard fills up in real time." },
  { n: 4, title: "Ask the AI for advice", desc: "What's selling? Who hasn't bought in a while? Get clear answers." },
];

const pageNav = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#showcase", label: "Preview" },
  { href: "#ai", label: "AI" },
  { href: "#get-started", label: "Get started" },
] as const;

function Landing() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) navigate({ to: "/dashboard" });
  }, [user, loading, navigate]);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2">
            <img src={logo} alt="Track Sales AI logo" width={32} height={32} className="h-8 w-8 rounded-lg object-contain" />
            <span className="text-lg font-semibold">Track Sales AI</span>
          </div>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Page sections">
            {pageNav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <Button asChild size="sm">
            <Link to="/auth">Sign in</Link>
          </Button>
        </div>
        <nav
          className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pb-3 md:hidden"
          aria-label="Page sections"
        >
          {pageNav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-md border bg-card px-3 py-2 text-sm font-medium text-muted-foreground"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>

      {/* Hero */}
      <section className="px-4 py-16 md:py-24">
        <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border bg-accent/40 px-3 py-1 text-xs font-medium text-accent-foreground">
              <Sparkles className="h-3 w-3" /> Built for small businesses
            </div>
            <h1 className="text-4xl font-bold tracking-tight md:text-6xl">
              Run your shop with{" "}
              <span
                className="bg-clip-text text-transparent"
                style={{ backgroundImage: "var(--gradient-primary)" }}
              >
                clarity
              </span>
            </h1>
            <p className="mt-6 text-lg text-muted-foreground">
              Track Sales AI keeps your customers, products, and sales in one easy place.
              An AI helper tells you what's working — in simple words anyone can understand.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="shadow-lg">
                <Link to="/auth">
                  Book a demo <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
            <div className="mt-6 rounded-xl border bg-card p-5 text-sm">
              <p className="font-semibold text-foreground">What to expect in the Demo session?</p>
              <ol className="mt-3 space-y-3 text-muted-foreground list-decimal pl-5">
                <li>
                  You speak to a customer care support on a video call who would help you understand
                  how TracksalesAI helps your business growth and expansion.
                </li>
                <li>
                  You sign up and pay your $1 monthly fee or $12 yearly fee to begin.
                </li>
                <li>
                  You start using TracksalesAI to grow your business.
                </li>
              </ol>
            </div>
          </div>
          <div className="relative">
            <img
              src={heroImage}
              alt="Track Sales AI business dashboard preview"
              width={1536}
              height={1024}
              className="rounded-2xl border shadow-2xl"
            />
          </div>
        </div>
      </section>

      {/* How it works */}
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

      {/* Features */}
      <section id="features" className="scroll-mt-28 px-4 py-16">
        <div className="mx-auto max-w-6xl">
          <div className="mb-10 text-center">
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Everything you need to grow</h2>
            <p className="mt-3 text-muted-foreground">Made for shop owners, not for accountants.</p>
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
              Built so anyone can use it
            </h2>
            <p className="mt-4 text-muted-foreground">
              No tech skills needed. If you can use a phone, you can run your business with Track Sales AI.
              The buttons are big, the words are plain, and help is always one tap away.
            </p>
            <ul className="mt-6 space-y-3 text-sm">
              <li className="flex gap-2"><span className="text-primary">✓</span> Search your products by name or category as you sell.</li>
              <li className="flex gap-2"><span className="text-primary">✓</span> Get a spreadsheet of your data with one click.</li>
              <li className="flex gap-2"><span className="text-primary">✓</span> Receive low-stock alerts before you run out.</li>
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
            <Link to="/auth">
              Create your free account <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} Track Sales AI
      </footer>
    </div>
  );
}
