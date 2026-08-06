import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  BookOpen,
  Search,
  Package,
  TrendingUp,
  Receipt,
  Users,
  Bell,
  MessageSquare,
  Sparkles,
  Smartphone,
  Globe,
  CreditCard,
  HelpCircle,
  ArrowRight,
  Wallet,
} from "lucide-react";

export const Route = createFileRoute("/help")({
  component: () => (
    <AppShell>
      <Help />
    </AppShell>
  ),
});

type Guide = { q: string; a: string; cat: string; cta?: { to: string; label: string } };

const categories = [
  { id: "all", label: "All", icon: BookOpen },
  { id: "products", label: "Products", icon: Package },
  { id: "sales", label: "Sales", icon: TrendingUp },
  { id: "money", label: "Money", icon: CreditCard },
  { id: "personal", label: "Personal Finance", icon: Wallet },
  { id: "team", label: "Team", icon: Users },
  { id: "ai", label: "AI & Reports", icon: Sparkles },
  { id: "app", label: "App & Account", icon: Smartphone },
] as const;

const guides: Guide[] = [
  {
    cat: "ai",
    q: "What can the AI Financial Assistant actually do for me?",
    a: "AI Insights is now a full assistant, not just a chatbot. It reads your real numbers and can act for you: create monthly or weekly budgets, set savings goals and emergency funds, add bill reminders and recurring expenses, record sales, expenses, customers and products, restock items, analyse spending, forecast cash flow and generate weekly/monthly/yearly reports. Anything it creates appears instantly on the matching page (Budget Planner, Savings Goals, Bill Reminders…).",
    cta: { to: "/insights", label: "Open AI Assistant" },
  },
  {
    cat: "ai",
    q: "How do I ask the AI to do something?",
    a: "Type or tap the mic and speak naturally — in English, Pidgin, Yoruba, Igbo, Hausa, French and more. Examples: “Create a ₦100,000 monthly budget”, “Remind me to pay electricity every 25th”, “Help me save ₦500,000 before December”, “Set a sales target of ₦5,000,000”, “Analyse why my profit reduced”, “Recommend products to restock”, “How much can I safely spend this week?”. When the AI performs an action you'll see a green confirmation chip under its reply.",
    cta: { to: "/insights", label: "Try it now" },
  },
  {
    cat: "ai",
    q: "Where are the AI Quick Actions and the Overview tab?",
    a: "On the assistant screen, the coloured tiles at the top (Record income, Record expense, Create budget, Savings goal, Bill reminder, Monthly report, Analyse spending, Forecast cash flow) start a task with one tap. Switch to the Overview tab for your premium finance dashboard: Financial Health Score, monthly income, spending, net profit, budget progress, savings progress, upcoming bills and a 6-month income-vs-spending chart.",
    cta: { to: "/insights", label: "Open Overview" },
  },
  {
    cat: "ai",
    q: "Does the assistant remember our previous conversations?",
    a: "Yes. Your conversation is saved to your account on this device, so the AI remembers the budgets, goals, reminders and targets you discussed and uses them in future advice. Tap the refresh icon in the assistant header to clear the memory and start fresh.",
  },
  {
    cat: "ai",
    q: "Can the AI read its answers out loud?",
    a: "Yes — voice output is on by default. Tap the speaker icon in the assistant header to mute or unmute it, and pick a language in the language selector so replies are spoken in that language.",
  },

  {
    cat: "personal",
    q: "How do I plan a monthly budget?",
    a: "Budget Planner → pick the month, then add a limit for each category (Food, Transport, Rent…). As you record expenses, each category fills up and turns red when you go over. Your Financial Health Score updates automatically.",
    cta: { to: "/budget", label: "Open Budget Planner" },
  },
  {
    cat: "personal",
    q: "What is the Financial Health Score?",
    a: "It blends three things for the current month: how much of your income you keep (savings rate), how well you stay inside your budget limits, and whether you're making progress on savings goals. 75+ is healthy, 50–74 is fair, below 50 needs attention. You'll now see it right on your Dashboard.",
    cta: { to: "/dashboard", label: "See it on Dashboard" },
  },
  {
    cat: "personal",
    q: "How do savings goals work?",
    a: "Savings → New goal. Give it a name (e.g. Rent, Laptop), a target amount and a date. Each time you put money aside, tap Add contribution — the progress bar and your health score both move.",
    cta: { to: "/savings", label: "Open Savings" },
  },
  {
    cat: "personal",
    q: "How do I get reminded about bills?",
    a: "Bills → Add bill. Enter the name, amount and due date, and choose whether it repeats monthly. You'll receive a notification before it's due, and you can mark it Paid in one tap.",
    cta: { to: "/bills", label: "Open Bills" },
  },
  {
    cat: "personal",
    q: "How do I manage recurring expenses?",
    a: "Recurring → add subscriptions, data plans, rent or salaries with their frequency. Tap 'Post to Expenses' when one is charged and it drops into your expense records instantly, so your reports stay accurate.",
    cta: { to: "/recurring", label: "Open Recurring" },
  },
  {
    cat: "personal",
    q: "How do I track my salary income?",
    a: "Salary Dashboard shows your monthly income, spending, and what's left. Add your salary once and it feeds your cash flow, budget and health score every month.",
    cta: { to: "/salary", label: "Open Salary Dashboard" },
  },
  {
    cat: "products",
    q: "How do I add my products?",
    a: "Go to Products → New product. Enter the name, price (in your selected currency), cost, and stock. Set a low-stock alert so you're warned when items run low.",
    cta: { to: "/products", label: "Open Products" },
  },
  {
    cat: "products",
    q: "How do I restock items?",
    a: "Open the product, tap Restock, enter the new quantity received, and an optional note. We log every restock so you can see your stock history.",
    cta: { to: "/products", label: "Open Products" },
  },
  {
    cat: "sales",
    q: "How do I record a sale?",
    a: "Sales → New sale. Search the product by name or category, choose a customer (optional), set quantity. Stock is reduced automatically and the customer's history updates.",
    cta: { to: "/sales", label: "Record a sale" },
  },
  {
    cat: "sales",
    q: "How do storefront orders work?",
    a: "If you're a Restaurant or Shop, your storefront link lets customers place orders without signing up. New orders show up in Orders, and once you mark them Completed, the sale is recorded automatically.",
    cta: { to: "/orders", label: "View orders" },
  },
  {
    cat: "money",
    q: "How do I track expenses?",
    a: "Expenses → Record expense. Pick a category (Rent, Utilities, Stock, Marketing, etc.) and amount. Reports use this to calculate real profit, not just revenue.",
    cta: { to: "/expenses", label: "Open Expenses" },
  },
  {
    cat: "money",
    q: "How do I create an invoice?",
    a: "Invoices → New invoice. Add items, set tax/discount, save. Tap 'Download PDF' to send it to your customer on WhatsApp, email, or anywhere.",
    cta: { to: "/invoices", label: "Open Invoices" },
  },
  {
    cat: "money",
    q: "How does the Tax Calculator work?",
    a: "Tax Calculator estimates the tax you owe based on your sales and expenses. It auto-detects your region from your selected currency. You can also enter custom rates.",
    cta: { to: "/tax", label: "Open Tax Calculator" },
  },
  {
    cat: "money",
    q: "How do I change my currency?",
    a: "Use the currency dropdown in the top header. Every amount across products, sales, expenses, invoices, and reports updates instantly.",
  },
  {
    cat: "team",
    q: "How do I invite team members?",
    a: "Team → Invite member. Enter their email and pick a role (Manager, Staff, Viewer). When they sign up with that email, they automatically get access to your business.",
    cta: { to: "/team", label: "Manage team" },
  },
  {
    cat: "team",
    q: "How do I message my team?",
    a: "Team → tap a member to open a real-time chat. Great for quick updates, restock requests, and shift handovers.",
    cta: { to: "/team", label: "Open team chat" },
  },
  {
    cat: "ai",
    q: "What can I ask AI Insights?",
    a: "Anything about your business — top sellers, slow movers, customers to follow up, low stock, monthly performance. Tap Listen to have the answer read aloud while you work.",
    cta: { to: "/insights", label: "Try AI Insights" },
  },
  {
    cat: "ai",
    q: "How do I read my reports?",
    a: "Reports shows revenue, profit, top products, and customer trends. Use date filters to compare months. Export to spreadsheet anytime to share with your accountant.",
    cta: { to: "/reports", label: "Open Reports" },
  },
  {
    cat: "money",
    q: "How does real-time currency conversion work?",
    a: "Pick a currency in the top header and every amount converts using live exchange rates (refreshed hourly). Your records stay stored in Naira, so switching currency never changes your data — only how you view it.",
  },
  {
    cat: "money",
    q: "How do I call, WhatsApp or email a customer fast?",
    a: "Every customer card now has Call, WhatsApp and Email buttons. Tap Call to dial, WhatsApp to open a chat with their number pre-filled, or Email to draft a message — no copying numbers.",
    cta: { to: "/customers", label: "Open Customers" },
  },
  {
    cat: "app",
    q: "How do I book an appointment?",
    a: "Appointments → New appointment. Add the title, who it's with, the date and time, and a note. You'll get a notification as it approaches, and you can mark it Completed or Cancelled afterwards.",
    cta: { to: "/appointments", label: "Open Appointments" },
  },
  {
    cat: "app",
    q: "How do I manage my notification inbox?",
    a: "Notifications page: search by keyword, switch between All / Unread / Read, mark items read or unread, delete a single alert, or clear the whole inbox. Tapping a notification opens the full message and links you to where it came from.",
    cta: { to: "/notifications", label: "Open Notifications" },
  },
  {
    cat: "app",
    q: "How do notifications work?",
    a: "The bell icon at the top shows announcements, support replies, new orders, and feedback updates. Tap any notification to open the full message and jump to the source.",
    cta: { to: "/notifications", label: "View notifications" },
  },
  {
    cat: "app",
    q: "How do I send feedback or get support?",
    a: "Feedback → write a message and rate your experience, or open Customer Support to chat with our team. Replies arrive as a notification.",
    cta: { to: "/feedback", label: "Send feedback" },
  },
  {
    cat: "app",
    q: "How do I install the app on my phone?",
    a: "On Chrome / Safari, tap the install banner that appears, or open the browser menu and choose 'Add to Home Screen'. The app then opens like a normal app and works offline for many tasks.",
  },
  {
    cat: "app",
    q: "How do I activate my subscription?",
    a: "Subscription page shows plans and bank details. After paying, submit a payment claim with your reference. An admin will review and activate your account, and you'll get a notification.",
    cta: { to: "/subscription", label: "Open Subscription" },
  },
];

import productsImg from "@/assets/guide-products.jpg";
import salesImg from "@/assets/guide-sales.jpg";
import moneyImg from "@/assets/guide-money.jpg";
import teamImg from "@/assets/guide-team.jpg";
import aiImg from "@/assets/guide-ai.jpg";
import appImg from "@/assets/guide-app.jpg";

const catMeta: Record<string, { color: string; icon: typeof BookOpen; image: string; tagline: string }> = {
  products: { color: "from-amber-500/15 to-orange-500/15", icon: Package, image: productsImg, tagline: "Add, restock and organize what you sell." },
  sales: { color: "from-emerald-500/15 to-teal-500/15", icon: TrendingUp, image: salesImg, tagline: "Record every sale in seconds." },
  money: { color: "from-sky-500/15 to-indigo-500/15", icon: Receipt, image: moneyImg, tagline: "Invoices, expenses, tax and currency." },
  team: { color: "from-fuchsia-500/15 to-pink-500/15", icon: Users, image: teamImg, tagline: "Invite staff, chat and assign roles." },
  ai: { color: "from-violet-500/15 to-purple-500/15", icon: Sparkles, image: aiImg, tagline: "Ask the AI, read smart insights." },
  personal: { color: "from-lime-500/15 to-emerald-500/15", icon: Wallet, image: moneyImg, tagline: "Budgets, savings, bills and salary." },
  app: { color: "from-slate-500/15 to-gray-500/15", icon: Smartphone, image: appImg, tagline: "Notifications, install and account." },
};

function Help() {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<string>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guides.filter((g) => {
      if (cat !== "all" && g.cat !== cat) return false;
      if (!q) return true;
      return g.q.toLowerCase().includes(q) || g.a.toLowerCase().includes(q);
    });
  }, [query, cat]);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Hero */}
      <div
        className="relative overflow-hidden rounded-3xl p-5 text-primary-foreground shadow-lg sm:p-7"
        style={{ background: "var(--gradient-primary)" }}
      >
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
            <BookOpen className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">How-to Guide</h1>
            <p className="mt-1 text-sm text-primary-foreground/85">
              Quick answers for getting the most out of Track Sales AI.
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="relative mt-4">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the guide…"
            className="h-11 rounded-full border-0 bg-card pl-10 text-foreground shadow-sm"
          />
        </div>
      </div>

      {/* Category chips */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {categories.map(({ id, label, icon: Icon }) => {
          const active = cat === id;
          return (
            <button
              key={id}
              onClick={() => setCat(id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground border-transparent"
                  : "bg-card text-foreground hover:bg-accent"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Category illustration */}
      {cat !== "all" && catMeta[cat] && (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <img
            src={catMeta[cat].image}
            alt={`${categories.find((c) => c.id === cat)?.label ?? ""} illustration`}
            loading="lazy"
            width={1024}
            height={640}
            className="h-36 w-full object-cover sm:h-44"
          />
          <div className="p-4">
            <p className="text-sm font-medium">{categories.find((c) => c.id === cat)?.label}</p>
            <p className="text-xs text-muted-foreground">{catMeta[cat].tagline}</p>
          </div>
        </div>
      )}

      {/* Results */}
      {filtered.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <HelpCircle className="h-10 w-10 text-muted-foreground" />
          <div>
            <p className="font-medium">No matching topics</p>
            <p className="text-sm text-muted-foreground">
              Try a different search term or category.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/feedback">Ask support</Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-2">
          {filtered.map((g, i) => {
            const meta = catMeta[g.cat] ?? { color: "from-muted to-muted", icon: BookOpen };
            const Icon = meta.icon;
            return (
              <Accordion key={`${g.cat}-${i}`} type="single" collapsible>
                <AccordionItem
                  value={`item-${i}`}
                  className="overflow-hidden rounded-2xl border bg-card shadow-sm"
                >
                  <AccordionTrigger className="px-4 py-3 text-left hover:no-underline">
                    <div className="flex w-full items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${meta.color}`}
                      >
                        <Icon className="h-4 w-4 text-foreground/80" />
                      </div>
                      <span className="text-sm font-medium leading-tight">{g.q}</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-4 pb-4">
                    <p className="text-sm leading-relaxed text-muted-foreground">{g.a}</p>
                    {g.cta && (
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="mt-3 rounded-full"
                      >
                        <Link to={g.cta.to}>
                          {g.cta.label} <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    )}
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            );
          })}
        </div>
      )}

      {/* Footer help card */}
      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent">
            <MessageSquare className="h-5 w-5 text-primary" />
          </div>
          <div>
            <p className="font-medium">Still need help?</p>
            <p className="text-xs text-muted-foreground">
              Chat with our support team — we usually reply the same day.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline">
            <Link to="/feedback">
              <Bell className="mr-1.5 h-3.5 w-3.5" /> Feedback
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/chat">
              <Globe className="mr-1.5 h-3.5 w-3.5" /> Chat
            </Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
