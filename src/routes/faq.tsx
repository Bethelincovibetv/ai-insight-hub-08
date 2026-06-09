import { createFileRoute, Link } from "@tanstack/react-router";
import { LandingNav } from "@/components/LandingNav";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ArrowRight, HelpCircle } from "lucide-react";

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "FAQ — Track Sales AI" },
      { name: "description", content: "Answers to common questions about Track Sales AI: free trial, pricing, billing, security, and how the app works." },
      { property: "og:title", content: "Frequently Asked Questions — Track Sales AI" },
      { property: "og:description", content: "Free trial, pricing, security, and how Track Sales AI helps small businesses grow." },
    ],
  }),
  component: FaqPage,
});

const faqs = [
  {
    q: "Is there really a free trial?",
    a: "Yes. Every new account gets a full 1-month free trial with access to every feature — no card required. After the trial ends, you choose a plan that fits your business.",
  },
  {
    q: "What happens after my free trial ends?",
    a: "Your account stays, but premium features pause until you subscribe to a paid plan. You can pick monthly, 2-month, or yearly billing on the Pricing page.",
  },
  {
    q: "How is the price calculated?",
    a: "The admin sets one monthly price. The 2-month plan is that price × 2, and the yearly plan is that price × 12. Updates show on the Pricing page automatically.",
  },
  {
    q: "How do I pay?",
    a: "You pay by bank transfer to the account shown on your Subscription page, then submit your payment reference. The admin activates your plan after confirming the transfer.",
  },
  {
    q: "Can I use Track Sales AI on my phone?",
    a: "Yes. It works on any phone, tablet, or computer. You can also install it on your phone like a regular app from your browser's menu.",
  },
  {
    q: "Is my business data private?",
    a: "Yes. Only you (and the staff you invite) can see your data. Everything is locked down by default with secure authentication.",
  },
  {
    q: "Can I add my team?",
    a: "Yes. You can invite staff, set their role (manager / staff / viewer), and choose exactly which features each person can access.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. You're never locked in. If you stop paying, your account simply returns to limited access — your data remains yours.",
  },
  {
    q: "Do I need training to use it?",
    a: "No. The buttons are big, the words are plain, and the built-in AI assistant answers your questions in everyday language.",
  },
];

function FaqPage() {
  return (
    <div className="min-h-screen bg-background">
      <LandingNav />

      <section className="px-4 py-14 md:py-20">
        <div className="mx-auto max-w-3xl">
          <div className="text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border bg-accent/40 px-3 py-1 text-xs font-medium text-accent-foreground">
              <HelpCircle className="h-3 w-3" /> FAQ
            </div>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">Frequently asked questions</h1>
            <p className="mt-4 text-lg text-muted-foreground">
              Everything you need to know about pricing, your free trial, and using Track Sales AI.
            </p>
          </div>

          <Accordion type="single" collapsible className="mt-10 rounded-2xl border bg-card px-4">
            {faqs.map((f, i) => (
              <AccordionItem key={i} value={`item-${i}`}>
                <AccordionTrigger className="text-left text-base font-semibold">{f.q}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>

          <div className="mt-12 rounded-3xl border bg-card p-8 text-center shadow-sm">
            <h2 className="text-2xl font-bold">Still have questions?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Book a quick demo and we'll walk you through everything.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button asChild>
                <Link to="/contact">Book a demo <ArrowRight className="ml-2 h-4 w-4" /></Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/pricing">See pricing</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
