import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { BookOpen } from "lucide-react";

export const Route = createFileRoute("/help")({
  component: () => <AppShell><Help /></AppShell>,
});

const guides = [
  { q: "How do I add my products?", a: "Go to Products → New product. Enter name, price (in your selected currency), cost, and stock. Set a low-stock alert so you're warned when items run low." },
  { q: "How do I record a sale?", a: "Open Sales → New sale, pick a product (search by name or category), choose a customer (optional), set quantity. Stock is reduced automatically." },
  { q: "How do I track expenses?", a: "Expenses → Record expense. Pick a category (Rent, Utilities, etc.) and amount. Reports use this to calculate real profit." },
  { q: "How do I create an invoice?", a: "Invoices → New invoice. Add items, set tax/discount, save. Click 'Download PDF' to send to your customer." },
  { q: "How do I change my currency?", a: "Use the currency dropdown in the top header. Every amount across products, sales, expenses, invoices, and reports updates instantly." },
  { q: "How do I invite team members?", a: "Team → Invite member. Enter their email and role (Manager, Staff, Viewer). When they sign up with that email, they automatically gain access to your business." },
  { q: "How do I message my team?", a: "Team Chat → pick a member to start a conversation. Messages are real-time." },
  { q: "How do notifications work?", a: "The bell icon shows platform announcements and replies from support. Click any notification to mark it read." },
  { q: "How do I send feedback or get support?", a: "Feedback → write a message and rate your experience. Support replies come back as a notification." },
  { q: "How do I install the app on my phone?", a: "On Chrome/Safari, tap the install banner that appears, or open the browser menu and choose 'Add to Home Screen'." },
];

function Help() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><BookOpen className="h-6 w-6" /> How-to Guide</h1>
        <p className="text-sm text-muted-foreground">Quick answers for getting the most out of Track Sales AI.</p>
      </div>
      <Card className="p-4">
        <Accordion type="single" collapsible className="w-full">
          {guides.map((g, i) => (
            <AccordionItem key={i} value={`item-${i}`}>
              <AccordionTrigger className="text-left">{g.q}</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">{g.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Card>
    </div>
  );
}
